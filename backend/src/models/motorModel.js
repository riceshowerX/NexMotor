// motorModel.js —— 电机数据访问层
// 所有 SQL 使用占位符；列名来自内部常量映射，不接受外部字符串拼接。
const { run, get, all } = require('./db');
const { SORT_MAP } = require('../utils/validation');

const ALLOWED_FIELDS = [
  'model', 'frameSize', 'power', 'voltage', 'current', 'rpm', 'efficiency',
  'powerFactor', 'frequency', 'poles', 'ip', 'insulation', 'mounting',
  'weight', 'connection', 'lockedRotorTorque', 'maxTorque',
  'startingCurrent', 'noise', 'description', 'imageUrl',
];

// LIKE 通配符转义，避免用户输入的 % / _ 变成模糊匹配
function escapeLike(value) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** 构造筛选 WHERE 子句（列表与计数共用，保证 total 与 data 口径一致） */
function buildWhere(filters = {}) {
  const clauses = [];
  const params = [];

  const addExact = (column, key) => {
    if (filters[key] !== undefined && filters[key] !== null && filters[key] !== '') {
      clauses.push(`${column} = ?`);
      params.push(filters[key]);
    }
  };

  const addRange = (column, minKey, maxKey) => {
    if (filters[minKey] !== undefined && filters[minKey] !== null && filters[minKey] !== '') {
      clauses.push(`${column} >= ?`);
      params.push(filters[minKey]);
    }
    if (filters[maxKey] !== undefined && filters[maxKey] !== null && filters[maxKey] !== '') {
      clauses.push(`${column} <= ?`);
      params.push(filters[maxKey]);
    }
  };

  const addLike = (column, key) => {
    const value = filters[key];
    if (typeof value === 'string' && value.trim() !== '') {
      clauses.push(`${column} LIKE ? ESCAPE '\\'`);
      params.push(`%${escapeLike(value.trim())}%`);
    }
  };

  addRange('power', 'power_min', 'power_max');
  addRange('rpm', 'rpm_min', 'rpm_max');
  addRange('efficiency', 'efficiency_min', 'efficiency_max');
  addRange('current', 'current_min', 'current_max');
  addRange('powerFactor', 'powerFactor_min', 'powerFactor_max');
  addRange('noise', 'noise_min', 'noise_max');

  addExact('voltage', 'voltage');
  addExact('frameSize', 'frameSize');
  addExact('poles', 'poles');
  addExact('ip', 'ip');
  addExact('insulation', 'insulation');
  addExact('frequency', 'frequency');
  addExact('mounting', 'mounting');
  addExact('connection', 'connection');

  addLike('model', 'model');
  addLike('description', 'description');

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return { where, params };
}

/** 排序：指定字段 + 空值统一排后 + id 兜底保证分页稳定 */
function buildOrderBy(sortBy) {
  const sort = SORT_MAP[sortBy];
  if (!sort) return 'ORDER BY model ASC, id ASC';
  return `ORDER BY ${sort.column} IS NULL, ${sort.column} ${sort.direction}, id ASC`;
}

async function countMotors(filters = {}) {
  const { where, params } = buildWhere(filters);
  const row = await get(`SELECT COUNT(*) AS total FROM motors ${where}`, params);
  return row ? row.total : 0;
}

/**
 * 列表查询
 * @param {object} filters 已校验的筛选条件
 * @param {{limit?:number, offset?:number}} pagination 不传则返回全部
 */
async function filterMotors(filters = {}, pagination = {}) {
  const { where, params } = buildWhere(filters);
  let sql = `SELECT * FROM motors ${where} ${buildOrderBy(filters.sortBy)}`;

  if (Number.isInteger(pagination.limit)) {
    sql += ' LIMIT ? OFFSET ?';
    params.push(pagination.limit, Number.isInteger(pagination.offset) ? pagination.offset : 0);
  }
  return all(sql, params);
}

async function getMotorById(id) {
  return get('SELECT * FROM motors WHERE id = ?', [id]);
}

function buildInsertPayload(motorData) {
  const fields = [];
  const values = [];
  for (const field of ALLOWED_FIELDS) {
    if (motorData[field] !== undefined && motorData[field] !== null) {
      fields.push(field);
      values.push(motorData[field]);
    }
  }
  return { fields, values };
}

/** 新增电机；返回值以数据库真实 id 为准，请求体中的 id 一律忽略 */
async function createMotor(motorData) {
  const { fields, values } = buildInsertPayload(motorData);
  if (fields.length === 0) throw new Error('没有提供任何数据');

  fields.push('createdAt', 'updatedAt');
  values.push(new Date().toISOString(), new Date().toISOString());

  const placeholders = fields.map(() => '?').join(', ');
  const result = await run(`INSERT INTO motors (${fields.join(', ')}) VALUES (${placeholders})`, values);
  return getMotorById(result.lastID);
}

/** 更新电机（部分更新）；显式 null 表示清空该字段 */
async function updateMotor(id, motorData) {
  const setClauses = [];
  const values = [];

  for (const field of ALLOWED_FIELDS) {
    if (motorData[field] !== undefined) {
      setClauses.push(`${field} = ?`);
      values.push(motorData[field]);
    }
  }
  if (setClauses.length === 0) return { changes: 0 };

  setClauses.push('updatedAt = ?');
  values.push(new Date().toISOString());
  values.push(id);

  const result = await run(`UPDATE motors SET ${setClauses.join(', ')} WHERE id = ?`, values);
  return { changes: result.changes };
}

/** 聚合统计：总数、功率/转速区间、机座号数量、最新更新时间 */
async function getMotorStats() {
  const row = await get(
    `SELECT COUNT(*) AS total,
            MIN(power) AS powerMin,
            MAX(power) AS powerMax,
            MIN(rpm) AS rpmMin,
            MAX(rpm) AS rpmMax,
            COUNT(DISTINCT frameSize) AS frameSizes,
            MAX(updatedAt) AS updatedAt
       FROM motors`
  );
  return {
    total: row?.total ?? 0,
    powerMin: row?.powerMin ?? null,
    powerMax: row?.powerMax ?? null,
    rpmMin: row?.rpmMin ?? null,
    rpmMax: row?.rpmMax ?? null,
    frameSizes: row?.frameSizes ?? 0,
    updatedAt: row?.updatedAt ?? null,
  };
}

/** 批量插入（导入用）：逐条插入并返回成功数量，失败由调用方按行处理 */
async function insertMany(list) {
  let inserted = 0;
  for (const motorData of list) {
    // eslint-disable-next-line no-await-in-loop -- sqlite3 单连接，顺序写入更稳定
    await createMotor(motorData);
    inserted += 1;
  }
  return inserted;
}

/** 已存在的型号列表（导入时查重用，只取一列，成本很低） */
async function listModels() {
  const rows = await all('SELECT model FROM motors');
  return rows.map((row) => row.model);
}

/**
 * 相关型号：优先同机座号，其次功率最接近，用于详情页「同类推荐」
 * @param {{id:number, frameSize?:string, power?:number}} motor
 */
async function findRelated(motor, limit = 4) {
  const rows = await all(
    `SELECT * FROM motors
      WHERE id <> ?
      ORDER BY CASE WHEN frameSize = ? THEN 0 ELSE 1 END,
               ABS(COALESCE(power, 0) - ?),
               model ASC
      LIMIT ?`,
    [motor.id, motor.frameSize || '', Number(motor.power) || 0, limit]
  );
  return rows;
}

async function deleteMotor(id) {
  const result = await run('DELETE FROM motors WHERE id = ?', [id]);
  return { changes: result.changes };
}

module.exports = {
  ALLOWED_FIELDS,
  buildWhere,
  countMotors,
  getMotorStats,
  insertMany,
  listModels,
  findRelated,
  filterMotors,
  getMotorById,
  createMotor,
  updateMotor,
  deleteMotor,
};
