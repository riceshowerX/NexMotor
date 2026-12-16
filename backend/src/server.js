// server.js —— HTTP 服务装配
// 改进点：统一错误码、请求日志、压缩、静态托管前端、限流、可配置信任代理、优雅关闭。
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');

const config = require('./config');
const logger = require('./utils/logger');
const { initializeDatabase, closeDatabase } = require('./models/db');
const authRoutes = require('./routes/authRoutes');
const motorRoutes = require('./routes/motorRoutes');
const { apiLimiter } = require('./middleware/rateLimit');

const app = express();

// 反向代理信任层数：部署在 Nginx / Cloudflare 之后务必设置 TRUST_PROXY，
// 否则 req.ip 全部是代理地址，限流会退化为全局计数。
if (config.trustProxy > 0) {
  app.set('trust proxy', config.trustProxy);
}
app.disable('x-powered-by');

app.use(
  helmet({
    // 本服务主要输出 JSON 与静态资源；CSP 由网关/CDN 统一收敛，避免误伤内联样式
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);
app.use(compression());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true); // curl / 同源 / 服务端调用
      if (config.corsOrigins.includes(origin)) return callback(null, true);
      logger.debug('CORS 拒绝来源', { origin });
      return callback(null, false); // 不返回 CORS 头，浏览器侧拦截即可
    },
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 86400,
  })
);

// 请求日志（带 requestId，便于串联排查）
app.use((req, res, next) => {
  req.id = crypto.randomBytes(6).toString('hex');
  res.setHeader('X-Request-Id', req.id);
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    if (config.isTest) return;
    const costMs = Number(process.hrtime.bigint() - start) / 1e6;
    const line = {
      requestId: req.id,
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      ms: Math.round(costMs),
      ip: req.ip,
    };
    if (res.statusCode >= 500) logger.error('请求异常', line);
    else if (res.statusCode >= 400) logger.warn('请求失败', line);
    else logger.debug('请求完成', line);
  });
  next();
});

app.use(express.json({ limit: config.bodyLimit }));

app.get('/health', (req, res) => {
  res.json({
    success: true,
    status: 'ok',
    uptime: Math.round(process.uptime()),
    ...(config.isProd ? {} : { env: config.env }),
  });
});

app.use('/api', apiLimiter);
app.use('/api/auth', authRoutes);
app.use('/api/motors', motorRoutes);

// 前端构建产物（同域部署时免 Nginx）
const distDir = path.resolve(__dirname, '../../frontend/dist');
const hasDist = config.serveStatic && fs.existsSync(path.join(distDir, 'index.html'));
if (hasDist) {
  app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '365d', immutable: true }));
  app.use(
    express.static(distDir, {
      index: false,
      maxAge: '1h',
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    })
  );
  logger.info('已开启前端静态资源托管', { distDir });
} else if (config.serveStatic) {
  logger.info('未找到 frontend/dist，跳过静态托管（开发环境由 Vite 提供页面）');
}

// API 404（JSON）
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, code: 'NOT_FOUND', message: '接口不存在' });
});

// SPA 前端路由回退：非 /api 的 GET 一律返回 index.html
if (hasDist) {
  app.get(/^\/(?!api(\/|$)).*/, (req, res, next) => {
    res.sendFile(path.join(distDir, 'index.html'), (err) => (err ? next(err) : undefined));
  });
}

app.use((req, res) => {
  res.status(404).json({ success: false, code: 'NOT_FOUND', message: '接口不存在' });
});

// 统一错误处理：把底层解析错误翻译成明确的业务错误码，不泄漏堆栈
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, code: 'INVALID_JSON', message: '请求体不是合法的 JSON' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, code: 'PAYLOAD_TOO_LARGE', message: '请求体过大' });
  }

  logger.error('未捕获异常', { requestId: req.id, url: req.originalUrl, error: err.stack || err.message });
  return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: '服务器内部错误' });
});

// ==================== 启动 / 关闭 ====================
function createHttpServer() {
  if (config.sslKeyPath && config.sslCertPath) {
    try {
      const options = {
        key: fs.readFileSync(config.sslKeyPath),
        cert: fs.readFileSync(config.sslCertPath),
      };
      logger.info('已加载 HTTPS 证书');
      return { server: https.createServer(options, app), protocol: 'https' };
    } catch (error) {
      logger.error('HTTPS 证书读取失败，服务未启动', error.message);
      throw error;
    }
  }
  if (config.isProd) {
    logger.warn('生产环境未配置 SSL_KEY_PATH / SSL_CERT_PATH，当前以 HTTP 启动；请在前面挂载 Nginx 或 CDN 终止 TLS');
  }
  return { server: http.createServer(app), protocol: 'http' };
}

async function startServer() {
  const configErrors = config.validateConfig();
  if (configErrors.length > 0) {
    configErrors.forEach((message) => logger.error(`配置错误：${message}`));
    process.exit(1);
  }

  await initializeDatabase();
  const { server, protocol } = createHttpServer();

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, () => {
      server.removeListener('error', reject);
      logger.info(`服务已启动：${protocol}://localhost:${config.port}（${config.env}）`);
      resolve();
    });
  });

  const shutdown = (signal) => {
    logger.info(`收到 ${signal}，开始优雅关闭`);
    const timer = setTimeout(() => {
      logger.warn('关闭超时，强制退出');
      process.exit(1);
    }, 10000);
    timer.unref();

    server.close(async () => {
      try {
        await closeDatabase();
      } catch (error) {
        logger.error('关闭数据库失败', error);
      }
      logger.info('进程已退出');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('uncaughtException', (error) => {
    logger.error('uncaughtException', error);
    process.exit(1);
  });
  process.on('unhandledRejection', (reason) => {
    logger.error('unhandledRejection', reason);
    process.exit(1);
  });

  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    if (error && error.code === 'EADDRINUSE') {
      logger.error(`端口 ${config.port} 已被占用，请修改 PORT 或释放端口`);
    } else if (error && error.code === 'EACCES') {
      logger.error(`没有权限监听端口 ${config.port}（1024 以下端口需要 root 或 setcap）`);
    } else {
      logger.error('服务启动失败', error);
    }
    process.exit(1);
  });
}

module.exports = { app, startServer };
