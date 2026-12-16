#!/usr/bin/env node
// scripts/reset-admin-password.js —— 重置管理员密码（替代原先硬编码 admin123 的 debug-db.js）
// 用法：
//   npm run reset-password -- 'NewPass123!'
// 行为：
//   - 校验密码强度（8-128 位，含字母和数字）；
//   - 更新已有 admin 的密码并吊销全部旧令牌（tokenVersion + 1）；
//   - 若 admin 不存在则创建。
const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3');

const config = require('../src/config');
const { checkPasswordStrength } = require('../src/controllers/authController');

const password = process.argv[2];
if (!password) {
  console.error('用法：npm run reset-password -- \'NewPass123!\'');
  process.exit(1);
}

const strengthError = checkPasswordStrength(password);
if (strengthError) {
  console.error(`密码不符合要求：${strengthError}`);
  process.exit(1);
}

const db = new sqlite3.Database(config.dbPath, async (err) => {
  if (err) {
    console.error('无法打开数据库：', err.message);
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 10);
  db.get('SELECT id FROM users WHERE username = ?', ['admin'], (findErr, row) => {
    if (findErr) {
      console.error('查询失败：', findErr.message);
      process.exit(1);
    }

    if (row) {
      db.run(
        'UPDATE users SET password = ?, tokenVersion = tokenVersion + 1 WHERE id = ?',
        [hash, row.id],
        (updateErr) => {
          if (updateErr) {
            console.error('更新失败：', updateErr.message);
            process.exit(1);
          }
          console.log('已重置 admin 密码，历史令牌全部失效。');
          db.close();
        }
      );
      return;
    }

    db.run(
      "INSERT INTO users (username, password, role, tokenVersion) VALUES ('admin', ?, 'admin', 0)",
      [hash],
      (insertErr) => {
        if (insertErr) {
          console.error('创建失败：', insertErr.message);
          process.exit(1);
        }
        console.log('已创建 admin 账号并设置密码。');
        db.close();
      }
    );
  });
});
