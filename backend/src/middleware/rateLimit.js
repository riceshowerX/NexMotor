// middleware/rateLimit.js —— 限流
// 1) apiLimiter：全接口每 IP 的兜底限流，防止单点刷接口；
// 2) passwordLimiter：改密接口限流（已认证用户才计数）；
// 3) loginGuard：只统计「登录失败」的守卫。
//    —— 修正原实现「错误密码尝试会锁死正确密码登录」的账号拒绝服务问题。
const rateLimit = require('express-rate-limit');
const config = require('../config');

const json = (message, code = 'RATE_LIMITED') => ({ success: false, code, message });

const apiLimiter = rateLimit({
  windowMs: config.apiRateLimitWindowMs,
  max: config.apiRateLimitMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) => req.path === '/health',
  message: json('请求过于频繁，请稍后再试'),
});

// 登录接口的粗粒度限流：限制单 IP 的 bcrypt 计算量（防 CPU 打满）
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: json('请求过于频繁，请稍后再试'),
});

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: json('操作过于频繁，请稍后再试'),
});

// ==================== 登录失败守卫 ====================
class LoginFailureGuard {
  constructor({ max, windowMs }) {
    this.max = max;
    this.windowMs = windowMs;
    this.entries = new Map();
    this.lastSweep = Date.now();
  }

  buildKey(req, username) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const name = String(username || '').toLowerCase().slice(0, 64);
    return `${ip}|${name}`;
  }

  sweep(now) {
    if (now - this.lastSweep < 60 * 1000) return;
    this.lastSweep = now;
    for (const [key, entry] of this.entries) {
      if (entry.blockedUntil && entry.blockedUntil <= now) {
        this.entries.delete(key);
      } else if (!entry.blockedUntil && now - entry.firstAt > this.windowMs) {
        this.entries.delete(key);
      }
    }
  }

  /** 是否已被锁定 */
  check(key) {
    const now = Date.now();
    this.sweep(now);
    const entry = this.entries.get(key);
    if (!entry) return { blocked: false };
    if (entry.blockedUntil && entry.blockedUntil > now) {
      return { blocked: true, retryAfterSec: Math.ceil((entry.blockedUntil - now) / 1000) };
    }
    if (!entry.blockedUntil && now - entry.firstAt > this.windowMs) {
      this.entries.delete(key);
      return { blocked: false };
    }
    return { blocked: false };
  }

  /** 记录一次失败；达到阈值则锁定一个窗口 */
  fail(key) {
    const now = Date.now();
    const entry = this.entries.get(key);
    if (!entry || (!entry.blockedUntil && now - entry.firstAt > this.windowMs)) {
      this.entries.set(key, { count: 1, firstAt: now, blockedUntil: 0 });
      return { remaining: this.max - 1 };
    }
    entry.count += 1;
    if (entry.count >= this.max) {
      entry.blockedUntil = now + this.windowMs;
      return { remaining: 0, blocked: true };
    }
    return { remaining: this.max - entry.count };
  }

  /** 登录成功即清零 */
  reset(key) {
    this.entries.delete(key);
  }

  /** 仅供测试使用 */
  clear() {
    this.entries.clear();
  }
}

const loginGuard = new LoginFailureGuard({
  max: config.loginFailMax,
  windowMs: config.loginFailWindowMs,
});

module.exports = { apiLimiter, loginLimiter, passwordLimiter, loginGuard, LoginFailureGuard, json };
