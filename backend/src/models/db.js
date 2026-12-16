// db.js —— SQLite 连接、建表、无损迁移、种子数据
// 设计要点：
// 1) 所有数据库操作提供 Promise 包装（run/get/all），调用方无需回调；
// 2) 迁移只做「加列 / 加索引」，绝不在启动时删除业务数据；
// 3) 开启 WAL 与 busy_timeout，避免并发写入直接 SQLITE_BUSY；
// 4) 唯一约束冲突只告警不处理，交由人工决定合并策略。
const sqlite3 = require('sqlite3');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const config = require('../config');
const logger = require('../utils/logger');

let db = null;

const run = (sql, params = []) =>
  new Promise((resolve, reject) => {
    if (!db) return reject(new Error('数据库未初始化'));
    db.run(sql, params, function onDone(err) {
      if (err) return reject(err);
      return resolve({ changes: this.changes, lastID: this.lastID });
    });
  });

const get = (sql, params = []) =>
  new Promise((resolve, reject) => {
    if (!db) return reject(new Error('数据库未初始化'));
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row || null)));
  });

const all = (sql, params = []) =>
  new Promise((resolve, reject) => {
    if (!db) return reject(new Error('数据库未初始化'));
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
  });

// ==================== 建表 ====================
const MOTORS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS motors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    model TEXT NOT NULL,
    frameSize TEXT NOT NULL,
    power REAL NOT NULL,
    voltage INTEGER NOT NULL,
    rpm INTEGER NOT NULL,
    efficiency REAL,
    description TEXT,
    imageUrl TEXT,
    current REAL,
    powerFactor REAL,
    frequency INTEGER DEFAULT 50,
    poles INTEGER,
    ip TEXT DEFAULT 'IP55',
    insulation TEXT DEFAULT 'F',
    mounting TEXT,
    weight REAL,
    connection TEXT,
    lockedRotorTorque REAL,
    maxTorque REAL,
    startingCurrent REAL,
    noise INTEGER,
    createdAt TEXT DEFAULT (datetime('now')),
    updatedAt TEXT DEFAULT (datetime('now'))
  );
`;

const USERS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    tokenVersion INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT DEFAULT (datetime('now'))
  );
`;

async function createTables() {
  await run(MOTORS_TABLE_SQL);
  await run(USERS_TABLE_SQL);
  logger.info('数据表就绪');
}

// ==================== 无损迁移 ====================
// 仅补充缺失列 / 创建索引；不删除、不改写任何既有行。
const MOTOR_COLUMNS = [
  ['current', 'REAL'],
  ['powerFactor', 'REAL'],
  ['frequency', 'INTEGER DEFAULT 50'],
  ['poles', 'INTEGER'],
  ['ip', "TEXT DEFAULT 'IP55'"],
  ['insulation', "TEXT DEFAULT 'F'"],
  ['mounting', 'TEXT'],
  ['weight', 'REAL'],
  ['connection', 'TEXT'],
  ['lockedRotorTorque', 'REAL'],
  ['maxTorque', 'REAL'],
  ['startingCurrent', 'REAL'],
  ['noise', 'INTEGER'],
  ['createdAt', 'TEXT'],
  ['updatedAt', 'TEXT'],
];

const USER_COLUMNS = [
  ['role', "TEXT NOT NULL DEFAULT 'admin'"],
  ['tokenVersion', 'INTEGER NOT NULL DEFAULT 0'],
  ['createdAt', 'TEXT'],
];

async function addMissingColumns(table, columns) {
  const existing = new Set((await all(`PRAGMA table_info(${table})`)).map((c) => c.name));
  const missing = columns.filter(([name]) => !existing.has(name));
  for (const [name, type] of missing) {
    await run(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
    logger.info(`迁移：${table} 新增列 ${name}`);
  }
}

// 为 model 建立唯一索引：
// - 已有等价唯一索引 → 跳过；
// - 存量存在重复 model → 只告警，不删数据、不建索引（由运维决定合并策略）；
// - 无重复 → 建索引。
async function ensureModelUniqueIndex() {
  const indexes = await all("PRAGMA index_list('motors')");
  for (const idx of indexes.filter((item) => item.unique === 1)) {
    const info = await all(`PRAGMA index_info('${idx.name}')`);
    if (info.length === 1 && info[0].name === 'model') {
      return; // 已存在 (model) 唯一索引
    }
  }

  const duplicates = await all(
    'SELECT model, COUNT(*) AS count FROM motors GROUP BY model HAVING COUNT(*) > 1 ORDER BY count DESC LIMIT 20'
  );
  if (duplicates.length > 0) {
    logger.warn(
      '检测到重复型号，已跳过唯一索引创建（不会删除任何数据）。请先人工合并重复型号后重启。',
      { duplicates: duplicates.map((row) => `${row.model}×${row.count}`) }
    );
    return;
  }

  await run('CREATE UNIQUE INDEX IF NOT EXISTS idx_motors_model ON motors(model)');
  await run('CREATE INDEX IF NOT EXISTS idx_motors_power ON motors(power)');
  await run('CREATE INDEX IF NOT EXISTS idx_motors_rpm ON motors(rpm)');
  logger.info('已创建型号唯一索引与常用筛选索引');
}

// ==================== 种子数据 ====================
const SEED_MOTORS = [
  {
    model: 'Y160M-4', frameSize: '160M', power: 11, voltage: 380, rpm: 1460, efficiency: 91.5,
    description: '三相异步电动机，适用于一般机械设备', imageUrl: null,
    current: 21.8, powerFactor: 0.84, frequency: 50, poles: 4, ip: 'IP55', insulation: 'F',
    mounting: 'IM B3', weight: 95, connection: 'Y', lockedRotorTorque: 2.2, maxTorque: 2.4,
    startingCurrent: 6.5, noise: 72,
  },
  {
    model: 'Y200L1-6', frameSize: '200L1', power: 18.5, voltage: 380, rpm: 970, efficiency: 92,
    description: '高效率三相异步电动机，节能型', imageUrl: null,
    current: 36.5, powerFactor: 0.85, frequency: 50, poles: 6, ip: 'IP55', insulation: 'F',
    mounting: 'IM B3', weight: 160, connection: 'Y', lockedRotorTorque: 2.1, maxTorque: 2.3,
    startingCurrent: 6.8, noise: 75,
  },
  {
    model: 'Y132S1-2', frameSize: '132S1', power: 5.5, voltage: 380, rpm: 2900, efficiency: 88.5,
    description: '高速三相异步电动机，适配风机与水泵', imageUrl: null,
    current: 11.1, powerFactor: 0.88, frequency: 50, poles: 2, ip: 'IP55', insulation: 'F',
    mounting: 'IM B3', weight: 64, connection: 'Y', lockedRotorTorque: 2.0, maxTorque: 2.2,
    startingCurrent: 7.5, noise: 78,
  },
  {
    model: 'YE3-112M-4', frameSize: '112M', power: 4, voltage: 380, rpm: 1440, efficiency: 88.6,
    description: 'IE3 超高效率三相异步电动机', imageUrl: null,
    current: 8.8, powerFactor: 0.82, frequency: 50, poles: 4, ip: 'IP55', insulation: 'F',
    mounting: 'IM B5', weight: 47, connection: 'Y', lockedRotorTorque: 2.3, maxTorque: 2.4,
    startingCurrent: 7.2, noise: 66,
  },
  {
    model: 'Y180M-4', frameSize: '180M', power: 18.5, voltage: 380, rpm: 1470, efficiency: 91,
    description: '中型三相异步电动机，通用型', imageUrl: null,
    current: 35.9, powerFactor: 0.86, frequency: 50, poles: 4, ip: 'IP54', insulation: 'F',
    mounting: 'IM B3', weight: 175, connection: 'Y', lockedRotorTorque: 2.2, maxTorque: 2.3,
    startingCurrent: 7.0, noise: 74,
  },
  {
    model: 'YD-160M-8/4', frameSize: '160M', power: 9, voltage: 380, rpm: 720, efficiency: 89,
    description: '变极多速三相异步电动机，双速 8/4 极', imageUrl: null,
    current: 20.5, powerFactor: 0.8, frequency: 50, poles: 8, ip: 'IP44', insulation: 'F',
    mounting: 'IM B35', weight: 110, connection: 'Delta', lockedRotorTorque: 2.0, maxTorque: 2.2,
    startingCurrent: 6.5, noise: 70,
  },
];

async function seedMotors() {
  const row = await get('SELECT COUNT(*) AS count FROM motors');
  if (row && row.count > 0) {
    logger.debug(`已有 ${row.count} 条电机数据，跳过种子插入`);
    return;
  }
  const columns = Object.keys(SEED_MOTORS[0]);
  const placeholders = columns.map(() => '?').join(', ');
  const sql = `INSERT INTO motors (${columns.join(', ')}) VALUES (${placeholders})`;
  for (const motor of SEED_MOTORS) {
    await run(sql, columns.map((key) => motor[key]));
  }
  logger.info(`已写入 ${SEED_MOTORS.length} 条示例电机数据`);
}

async function seedAdmin() {
  const row = await get('SELECT COUNT(*) AS count FROM users');
  if (row && row.count > 0) return;

  const hasEnvPassword = Boolean(config.adminPassword);
  const plain = hasEnvPassword ? config.adminPassword : crypto.randomBytes(9).toString('base64url');
  const hash = await bcrypt.hash(plain, 10);
  await run("INSERT INTO users (username, password, role, tokenVersion) VALUES ('admin', ?, 'admin', 0)", [hash]);

  if (hasEnvPassword) {
    logger.info('已创建管理员账号 admin（密码来自 ADMIN_PASSWORD 环境变量）');
  } else {
    logger.warn('已创建管理员账号 admin，初始密码仅本次启动打印，请立即登录后台修改', {
      initialPassword: plain,
    });
  }
}

// ==================== 初始化 / 关闭 ====================
function openDatabase() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(config.dbPath, (err) => {
      if (err) return reject(err);
      return resolve();
    });
  });
}

async function initializeDatabase() {
  await openDatabase();
  logger.info(`数据库已连接：${config.dbPath}`);

  try {
    await run('PRAGMA journal_mode = WAL');
    await run('PRAGMA busy_timeout = 5000');
  } catch (error) {
    logger.warn('设置 SQLite PRAGMA 失败（可忽略，但并发写入性能可能下降）', error.message);
  }

  await createTables();
  await addMissingColumns('motors', MOTOR_COLUMNS);
  await addMissingColumns('users', USER_COLUMNS);
  await ensureModelUniqueIndex();
  await seedMotors();
  await seedAdmin();
}

function closeDatabase() {
  return new Promise((resolve, reject) => {
    if (!db) return resolve();
    const instance = db;
    instance.close((err) => {
      db = null;
      if (err) return reject(err);
      logger.info('数据库已关闭');
      return resolve();
    });
  });
}

module.exports = {
  initializeDatabase,
  closeDatabase,
  run,
  get,
  all,
  SEED_MOTORS,
};
