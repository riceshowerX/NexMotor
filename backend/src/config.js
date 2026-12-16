// config.js —— 集中读取与校验环境变量（全项目唯一入口）
// 说明：所有模块通过 require('../config') 获取配置，避免 dotenv 加载顺序依赖。
const path = require('path');
const dotenv = require('dotenv');

// 只加载 backend/.env（不覆盖已存在的 process.env，测试与容器注入优先）
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const NODE_ENV = process.env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';
const isTest = NODE_ENV === 'test';

function toInt(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

function toBool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return /^(1|true|yes|on)$/i.test(String(value));
}

// CORS 白名单：生产读 CORS_ORIGIN（逗号分隔），未配置或仍是占位符时回退开发地址
function buildCorsOrigins() {
  const raw = process.env.CORS_ORIGIN;
  const usable = raw && !/yourdomain\.com/i.test(raw);
  if (usable) {
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return ['http://localhost:3000', 'http://localhost:5173'];
}

const config = {
  env: NODE_ENV,
  isProd,
  isTest,
  port: toInt(process.env.PORT, 5000),
  dbPath: process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.resolve(__dirname, '../motors.db'),

  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  corsOrigins: buildCorsOrigins(),
  corsConfigured: Boolean(process.env.CORS_ORIGIN && !/yourdomain\.com/i.test(process.env.CORS_ORIGIN)),

  // 反向代理层数：部署在 Nginx/Cloudflare 之后请设为实际跳数（默认 0 = 不信任）
  trustProxy: process.env.TRUST_PROXY === undefined ? 0 : toInt(process.env.TRUST_PROXY, 0),

  bodyLimit: process.env.BODY_LIMIT || '1mb',

  // 通用接口限流（每 IP / 窗口）
  apiRateLimitWindowMs: toInt(process.env.API_RATE_WINDOW_MS, 15 * 60 * 1000),
  apiRateLimitMax: toInt(process.env.API_RATE_MAX, 600),

  // 登录失败守卫：同一 IP+账号在窗口内允许的失败次数（只有失败才计数）
  loginFailWindowMs: toInt(process.env.LOGIN_FAIL_WINDOW_MS, 15 * 60 * 1000),
  loginFailMax: toInt(process.env.LOGIN_FAIL_MAX, 8),

  // 管理员初始密码（仅 users 表为空时使用；为空则生成随机密码并打印一次）
  adminPassword: process.env.ADMIN_PASSWORD || '',

  // 是否由本进程托管前端构建产物（frontend/dist 存在时生效）
  serveStatic: toBool(process.env.SERVE_STATIC, true),

  // HTTPS 证书（生产环境可选；两者都配置才启用 HTTPS）
  sslKeyPath: process.env.SSL_KEY_PATH || '',
  sslCertPath: process.env.SSL_CERT_PATH || '',

  logSql: toBool(process.env.LOG_SQL, false),
  logLevel: process.env.LOG_LEVEL || (isTest ? 'error' : 'info'),
};

/** 启动前的致命配置检查，返回错误信息数组 */
function validateConfig() {
  const errors = [];
  const secret = config.jwtSecret;
  if (!secret) {
    errors.push('JWT_SECRET 未配置。请在 backend/.env 中设置至少 32 位随机字符串（openssl rand -base64 48）。');
  } else if (secret.length < 32) {
    errors.push(`JWT_SECRET 长度不足（当前 ${secret.length} 位，至少 32 位）。`);
  } else if (/your-secret|please_replace|changeme/i.test(secret)) {
    errors.push('JWT_SECRET 仍是示例占位值，请替换为真正的随机密钥。');
  }
  // 前后端同源部署（后端直接托管 frontend/dist）时不跨域，无需 CORS_ORIGIN；
  // 否则必须显式配置白名单，避免生产环境回退到本地开发地址。
  if (config.isProd && !config.corsConfigured && !config.serveStatic) {
    errors.push('生产环境必须配置 CORS_ORIGIN（逗号分隔的完整来源，如 https://nexmotor.com）；若由本服务托管前端静态文件，请设置 SERVE_STATIC=true。');
  }
  return errors;
}

module.exports = config;
module.exports.validateConfig = validateConfig;
