// controllers/authController.js —— 登录 / 当前用户 / 修改密码
const logger = require('../utils/logger');
const userModel = require('../models/user');
const { signToken } = require('../middleware/auth');
const { loginGuard } = require('../middleware/rateLimit');

const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;
const USERNAME_MAX = 64;

/** 密码强度：长度 8-128，且同时包含字母与数字 */
function checkPasswordStrength(password) {
  if (typeof password !== 'string') return '密码格式不正确';
  if (password.length < PASSWORD_MIN) return `密码长度不能少于 ${PASSWORD_MIN} 位`;
  if (password.length > PASSWORD_MAX) return `密码长度不能超过 ${PASSWORD_MAX} 位`;
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return '密码需同时包含字母和数字';
  return null;
}

const login = async (req, res) => {
  const { username, password } = req.body || {};

  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: '请输入用户名和密码' });
  }
  if (username.length > USERNAME_MAX || password.length > PASSWORD_MAX) {
    return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: '用户名或密码格式不正确' });
  }

  const key = loginGuard.buildKey(req, username);
  const guard = loginGuard.check(key);
  if (guard.blocked) {
    return res.status(429).json({
      success: false,
      code: 'TOO_MANY_ATTEMPTS',
      message: `登录失败次数过多，请 ${Math.ceil(guard.retryAfterSec / 60)} 分钟后再试`,
    });
  }

  try {
    const user = await userModel.validatePassword(username.trim(), password);
    if (!user) {
      loginGuard.fail(key);
      // 统一话术，不区分「用户不存在」与「密码错误」
      return res.status(401).json({ success: false, code: 'INVALID_CREDENTIALS', message: '用户名或密码错误' });
    }

    loginGuard.reset(key);
    const token = signToken(user);
    return res.json({
      success: true,
      message: '登录成功',
      token,
      user: { id: user.id, username: user.username, role: user.role },
    });
  } catch (error) {
    logger.error('登录失败', error);
    return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: '服务器错误' });
  }
};

const getCurrentUser = (req, res) => {
  res.json({
    success: true,
    user: { id: req.user.id, username: req.user.username, role: req.user.role },
  });
};

const changePasswordHandler = async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};

  if (typeof oldPassword !== 'string' || typeof newPassword !== 'string' || !oldPassword || !newPassword) {
    return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message: '原密码和新密码不能为空' });
  }

  const strengthError = checkPasswordStrength(newPassword);
  if (strengthError) {
    return res.status(400).json({ success: false, code: 'WEAK_PASSWORD', message: strengthError });
  }
  if (oldPassword === newPassword) {
    return res.status(400).json({ success: false, code: 'SAME_PASSWORD', message: '新密码不能与原密码相同' });
  }

  try {
    // 注意：旧密码错误返回 400 而不是 401，
    // 否则前端拦截器会把它当成「登录失效」并强制退出登录。
    const result = await userModel.changePassword(req.user.id, oldPassword, newPassword);
    if (result === 'not_found') {
      return res.status(404).json({ success: false, code: 'USER_NOT_FOUND', message: '用户不存在' });
    }
    if (result === 'bad_old') {
      return res.status(400).json({ success: false, code: 'INVALID_OLD_PASSWORD', message: '原密码不正确' });
    }
    if (result === 'same_as_old') {
      return res.status(400).json({ success: false, code: 'SAME_PASSWORD', message: '新密码不能与原密码相同' });
    }

    logger.info('管理员修改密码成功，旧令牌已吊销', { username: req.user.username });
    return res.json({ success: true, message: '密码修改成功，请使用新密码重新登录' });
  } catch (error) {
    logger.error('修改密码失败', error);
    return res.status(500).json({ success: false, code: 'INTERNAL_ERROR', message: '服务器错误' });
  }
};

const logout = (req, res) => {
  // JWT 无状态：前端删除令牌即可；此处仅作为语义化端点
  res.json({ success: true, message: '已退出登录' });
};

module.exports = {
  login,
  getCurrentUser,
  changePassword: changePasswordHandler,
  logout,
  checkPasswordStrength,
  PASSWORD_MIN,
  PASSWORD_MAX,
};
