// middleware/auth.js —— JWT 校验 + 令牌吊销 + 角色控制
// 关键改进：
// 1) 不再在模块加载时读取 process.env（彻底消除 require 顺序依赖）；
// 2) 每次请求校验 users.tokenVersion，改密后旧 token 立即失效；
// 3) 提供 requireRole 做最小 RBAC，不再「有 token 就能写」。
const jwt = require('jsonwebtoken');
const config = require('../config');
const { get } = require('../models/db');
const logger = require('../utils/logger');

function unauthorized(res, message, code = 'UNAUTHORIZED') {
  return res.status(401).json({ success: false, code, message });
}

async function authenticateToken(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return unauthorized(res, '未提供认证令牌');
  }
  if (!config.jwtSecret) {
    logger.error('JWT_SECRET 未配置，无法校验令牌');
    return res.status(500).json({ success: false, code: 'SERVER_MISCONFIGURED', message: '服务端认证配置缺失' });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return unauthorized(res, '登录已过期，请重新登录', 'TOKEN_EXPIRED');
    }
    return res.status(403).json({ success: false, code: 'TOKEN_INVALID', message: '认证令牌无效' });
  }

  try {
    const user = await get('SELECT id, username, role, tokenVersion FROM users WHERE id = ?', [decoded.userId]);
    if (!user) {
      return unauthorized(res, '账号不存在或已被删除', 'USER_NOT_FOUND');
    }
    if ((user.tokenVersion || 0) !== (decoded.tv || 0)) {
      return unauthorized(res, '登录状态已失效，请重新登录', 'TOKEN_REVOKED');
    }
    req.user = { id: user.id, username: user.username, role: user.role };
    return next();
  } catch (error) {
    return next(error);
  }
}

/** 最小角色校验；用法：router.post('/', authenticateToken, requireRole('admin'), handler) */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return unauthorized(res, '未提供认证令牌');
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, code: 'FORBIDDEN', message: '没有操作权限' });
    }
    return next();
  };
}

function signToken(user) {
  return jwt.sign(
    { userId: user.id, username: user.username, role: user.role, tv: user.tokenVersion || 0 },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn, algorithm: 'HS256' }
  );
}

module.exports = { authenticateToken, requireRole, signToken };
