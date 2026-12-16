// user.js —— 管理员账号数据访问
const bcrypt = require('bcryptjs');
const { run, get } = require('./db');

const PUBLIC_FIELDS = 'id, username, role, tokenVersion';

async function getUserByUsername(username) {
  return get(`SELECT ${PUBLIC_FIELDS}, password FROM users WHERE username = ?`, [username]);
}

async function getUserById(id) {
  return get(`SELECT ${PUBLIC_FIELDS}, password FROM users WHERE id = ?`, [id]);
}

async function createUser(username, password, role = 'admin') {
  const hash = await bcrypt.hash(password, 10);
  try {
    const result = await run('INSERT INTO users (username, password, role, tokenVersion) VALUES (?, ?, ?, 0)', [
      username,
      hash,
      role,
    ]);
    return { id: result.lastID, username, role };
  } catch (error) {
    if (String(error.code).startsWith('SQLITE_CONSTRAINT')) {
      throw new Error('用户名已存在');
    }
    throw error;
  }
}

/** 校验账号密码；成功返回不含 password 的用户对象，失败返回 null */
async function validatePassword(username, password) {
  const user = await getUserByUsername(username);
  if (!user) return null;
  const matched = await bcrypt.compare(password, user.password);
  if (!matched) return null;
  const { password: _ignored, ...safe } = user;
  return safe;
}

/**
 * 修改密码并吊销旧令牌（tokenVersion + 1）
 * @returns {'ok'|'not_found'|'bad_old'|'same_as_old'}
 */
async function changePassword(userId, oldPassword, newPassword) {
  const user = await getUserById(userId);
  if (!user) return 'not_found';

  const matched = await bcrypt.compare(oldPassword, user.password);
  if (!matched) return 'bad_old';
  if (oldPassword === newPassword) return 'same_as_old';

  const hash = await bcrypt.hash(newPassword, 10);
  await run('UPDATE users SET password = ?, tokenVersion = tokenVersion + 1 WHERE id = ?', [hash, userId]);
  return 'ok';
}

module.exports = {
  getUserByUsername,
  getUserById,
  createUser,
  validatePassword,
  changePassword,
};
