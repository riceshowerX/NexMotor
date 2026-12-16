// controllers/motorController.js —— 电机 CRUD / 筛选 / 导出
const motorModel = require('../models/motorModel');
const { validateMotorPayload, parseFilterQuery, parsePagination } = require('../utils/validation');
const { toCsv, parseCsv } = require('../utils/csv');
const logger = require('../utils/logger');

const fail = (res, status, code, message, field) =>
  res.status(status).json({ success: false, code, message, ...(field ? { field } : {}) });

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}

/** GET /api/motors —— 筛选 + 排序 + 可选分页 */
const getMotors = async (req, res) => {
  try {
    const parsedFilters = parseFilterQuery(req.query);
    if (!parsedFilters.ok) {
      return fail(res, 400, parsedFilters.code, parsedFilters.message, parsedFilters.field);
    }

    const pagination = parsePagination(req.query, { defaultSize: 12, maxSize: 100 });
    if (pagination.error) {
      return fail(res, 400, pagination.error.code, pagination.error.message, pagination.error.field);
    }

    const filters = parsedFilters.filters;
    const total = await motorModel.countMotors(filters);

    if (!pagination.paged) {
      const data = await motorModel.filterMotors(filters);
      return res.json({ success: true, data, total, page: 1, pageSize: total || 0, pages: 1 });
    }

    const offset = (pagination.page - 1) * pagination.pageSize;
    const data = await motorModel.filterMotors(filters, { limit: pagination.pageSize, offset });
    return res.json({
      success: true,
      data,
      total,
      page: pagination.page,
      pageSize: pagination.pageSize,
      pages: Math.max(1, Math.ceil(total / pagination.pageSize)),
    });
  } catch (error) {
    logger.error('获取电机列表失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
};

/** GET /api/motors/:id */
const getMotorById = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return fail(res, 400, 'INVALID_ID', '无效的电机 ID');

  try {
    const motor = await motorModel.getMotorById(id);
    if (!motor) return fail(res, 404, 'NOT_FOUND', '电机不存在');
    return res.json({ success: true, data: motor });
  } catch (error) {
    logger.error('获取电机详情失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
};

/** POST /api/motors */
const addMotor = async (req, res) => {
  const parsed = validateMotorPayload(req.body, { partial: false });
  if (!parsed.ok) {
    return fail(res, 400, parsed.code, parsed.message, parsed.field);
  }

  try {
    const created = await motorModel.createMotor(parsed.value);
    return res.status(201).json({
      success: true,
      message: '电机添加成功',
      data: created,
    });
  } catch (error) {
    if (String(error.code).startsWith('SQLITE_CONSTRAINT')) {
      return fail(res, 409, 'DUPLICATE_MODEL', '该型号已存在，请使用不同的型号');
    }
    logger.error('添加电机失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '添加失败');
  }
};

/** PUT /api/motors/:id */
const updateMotor = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return fail(res, 400, 'INVALID_ID', '无效的电机 ID');

  const body = req.body;
  if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
    return fail(res, 400, 'EMPTY_PAYLOAD', '没有提供更新数据');
  }

  const parsed = validateMotorPayload(body, { partial: true });
  if (!parsed.ok) {
    return fail(res, 400, parsed.code, parsed.message, parsed.field);
  }

  try {
    const existing = await motorModel.getMotorById(id);
    if (!existing) return fail(res, 404, 'NOT_FOUND', '电机不存在');

    await motorModel.updateMotor(id, parsed.value);
    const updated = await motorModel.getMotorById(id);
    return res.json({ success: true, message: '更新成功', data: updated });
  } catch (error) {
    if (String(error.code).startsWith('SQLITE_CONSTRAINT')) {
      return fail(res, 409, 'DUPLICATE_MODEL', '该型号已存在，请使用不同的型号');
    }
    logger.error('更新电机失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '更新失败');
  }
};

/** DELETE /api/motors/:id */
const deleteMotor = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return fail(res, 400, 'INVALID_ID', '无效的电机 ID');

  try {
    const { changes } = await motorModel.deleteMotor(id);
    if (changes === 0) return fail(res, 404, 'NOT_FOUND', '电机不存在');
    return res.json({ success: true, message: '删除成功' });
  } catch (error) {
    logger.error('删除电机失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '删除失败');
  }
};

const CSV_COLUMNS = [
  { key: 'model', title: '型号' },
  { key: 'frameSize', title: '机座号' },
  { key: 'power', title: '额定功率(kW)' },
  { key: 'voltage', title: '额定电压(V)' },
  { key: 'current', title: '额定电流(A)' },
  { key: 'rpm', title: '额定转速(rpm)' },
  { key: 'efficiency', title: '效率(%)' },
  { key: 'powerFactor', title: '功率因数' },
  { key: 'frequency', title: '频率(Hz)' },
  { key: 'poles', title: '极数' },
  { key: 'ip', title: '防护等级' },
  { key: 'insulation', title: '绝缘等级' },
  { key: 'mounting', title: '安装方式' },
  { key: 'connection', title: '接法' },
  { key: 'weight', title: '重量(kg)' },
  { key: 'lockedRotorTorque', title: '堵转转矩倍数' },
  { key: 'maxTorque', title: '最大转矩倍数' },
  { key: 'startingCurrent', title: '起动电流倍数' },
  { key: 'noise', title: '噪声(dB)' },
  { key: 'description', title: '描述' },
];

/** GET /api/motors/export —— 按当前筛选条件导出 CSV（最多 5000 行） */
const exportMotors = async (req, res) => {
  try {
    const parsedFilters = parseFilterQuery(req.query);
    if (!parsedFilters.ok) {
      return fail(res, 400, parsedFilters.code, parsedFilters.message, parsedFilters.field);
    }

    // 导出沿用界面的排序，避免「看到的是功率升序、导出的是型号升序」
    const rows = await motorModel.filterMotors(
      { ...parsedFilters.filters, sortBy: req.query.sortBy },
      { limit: 5000, offset: 0 }
    );
    const csv = toCsv(CSV_COLUMNS, rows);
    const stamp = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="nexmotor-motors-${stamp}.csv"`);
    return res.send(csv);
  } catch (error) {
    logger.error('导出 CSV 失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '导出失败');
  }
};

/** GET /api/motors/stats —— 首页/看板用的聚合统计（不受分页影响） */
const getMotorStats = async (req, res) => {
  try {
    const stats = await motorModel.getMotorStats();
    return res.json({ success: true, data: stats });
  } catch (error) {
    logger.error('读取统计数据失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '读取统计数据失败');
  }
};

/** GET /api/motors/:id/related —— 同类推荐：同机座号优先，其次功率最接近 */
const getRelatedMotors = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return fail(res, 400, 'INVALID_ID', '无效的电机 ID');

  try {
    const motor = await motorModel.getMotorById(id);
    if (!motor) return fail(res, 404, 'NOT_FOUND', '电机不存在');

    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 4, 1), 8);
    const related = await motorModel.findRelated(motor, limit);
    return res.json({ success: true, data: related });
  } catch (error) {
    logger.error('获取相关型号失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '获取相关型号失败');
  }
};

const IMPORT_MAX_ROWS = 2000;
const NUMERIC_FIELDS = new Set([
  'power', 'voltage', 'current', 'rpm', 'efficiency', 'powerFactor', 'frequency',
  'poles', 'weight', 'lockedRotorTorque', 'maxTorque', 'startingCurrent', 'noise',
]);

/** 表头 → 字段名：同时接受导出用的中文表头与字段名本身 */
const HEADER_ALIASES = {
  型号: 'model', model: 'model',
  机座号: 'frameSize', frameSize: 'frameSize',
  '额定功率(kw)': 'power', '额定功率（kw）': 'power', '额定功率': 'power', power: 'power',
  '额定电压(v)': 'voltage', '额定电压（v）': 'voltage', '额定电压': 'voltage', voltage: 'voltage',
  '额定电流(a)': 'current', '额定电流（a）': 'current', '额定电流': 'current', current: 'current',
  '额定转速(rpm)': 'rpm', '额定转速': 'rpm', rpm: 'rpm',
  '效率(%)': 'efficiency', '效率': 'efficiency', efficiency: 'efficiency',
  功率因数: 'powerFactor', powerFactor: 'powerFactor',
  '频率(hz)': 'frequency', '频率': 'frequency', frequency: 'frequency',
  极数: 'poles', poles: 'poles',
  防护等级: 'ip', 防护等级ip: 'ip', ip: 'ip',
  绝缘等级: 'insulation', insulation: 'insulation',
  安装方式: 'mounting', mounting: 'mounting',
  接法: 'connection', connection: 'connection',
  '重量(kg)': 'weight', '重量': 'weight', weight: 'weight',
  '堵转转矩倍数': 'lockedRotorTorque', lockedRotorTorque: 'lockedRotorTorque',
  '最大转矩倍数': 'maxTorque',
  最大转矩倍数: 'maxTorque', maxTorque: 'maxTorque',
  '起动电流倍数': 'startingCurrent', startingCurrent: 'startingCurrent',
  '噪声(db)': 'noise', '噪声': 'noise', noise: 'noise',
  描述: 'description', description: 'description',
  图片地址: 'imageUrl', imageUrl: 'imageUrl',
};

function normalizeHeader(text) {
  return String(text || '')
    .replace(/^\uFEFF/, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function coerceValue(field, raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return undefined;
  if (NUMERIC_FIELDS.has(field)) {
    const numeric = Number(text.replace(/,/g, ''));
    return Number.isFinite(numeric) ? numeric : text; // 非法数字原样交给校验层报错
  }
  return text;
}

/**
 * POST /api/motors/import —— CSV 批量导入
 * body: text/csv 原文，或 JSON { csv: "..." }
 * query: dryRun=1 只校验不写库
 */
const importMotors = async (req, res) => {
  const raw = typeof req.body === 'string' ? req.body : req.body?.csv;
  const dryRun = /^(1|true|yes)$/i.test(String(req.query.dryRun || req.body?.dryRun || ''));

  if (!raw || String(raw).trim() === '') {
    return fail(res, 400, 'EMPTY_PAYLOAD', '没有收到 CSV 内容');
  }

  let lines;
  try {
    lines = parseCsv(raw);
  } catch (error) {
    return fail(res, 400, 'INVALID_CSV', 'CSV 解析失败，请检查引号是否成对');
  }

  if (lines.length < 2) {
    return fail(res, 400, 'EMPTY_PAYLOAD', 'CSV 至少需要表头与一行数据');
  }

  const header = lines[0].map((cell) => HEADER_ALIASES[normalizeHeader(cell)]);
  const rows = lines.slice(1);
  if (rows.length > IMPORT_MAX_ROWS) {
    return fail(res, 400, 'TOO_MANY_ROWS', `单次最多导入 ${IMPORT_MAX_ROWS} 行，当前 ${rows.length} 行`);
  }

  const missing = REQUIRED_IMPORT_COLUMNS.filter((field) => !header.includes(field));
  if (missing.length > 0) {
    return fail(res, 400, 'MISSING_COLUMNS', `缺少必需列：${missing.join('、')}`);
  }

  try {
    const existing = new Set((await motorModel.listModels()).map((model) => String(model).toLowerCase()));
    const errors = [];
    const valid = [];
    const preview = [];

    rows.forEach((cells, index) => {
      const line = index + 2; // 表头占第 1 行
      const payload = {};
      header.forEach((field, columnIndex) => {
        if (!field) return;
        const value = coerceValue(field, cells[columnIndex]);
        if (value !== undefined) payload[field] = value;
      });

      const parsed = validateMotorPayload(payload, { partial: false });
      if (!parsed.ok) {
        errors.push({ line, model: payload.model || '', message: parsed.message });
        return;
      }

      const key = String(parsed.value.model).toLowerCase();
      if (existing.has(key)) {
        errors.push({ line, model: parsed.value.model, message: '型号已存在，已跳过' });
        return;
      }

      existing.add(key); // 同一文件内的重复也拦掉
      valid.push(parsed.value);
      if (preview.length < 5) preview.push(parsed.value);
    });

    let imported = 0;
    if (!dryRun) {
      for (const item of valid) {
        try {
          // eslint-disable-next-line no-await-in-loop -- 顺序写入，便于按行归因错误
          await motorModel.createMotor(item);
          imported += 1;
        } catch (error) {
          errors.push({
            line: '',
            model: item.model,
            message: String(error.code).startsWith('SQLITE_CONSTRAINT') ? '型号已存在' : '写入失败',
          });
        }
      }
    }

    return res.json({
      success: true,
      data: {
        dryRun,
        total: rows.length,
        valid: valid.length,
        imported,
        skipped: errors.length,
        preview,
        errors: errors.slice(0, 100),
      },
    });
  } catch (error) {
    logger.error('导入电机失败', error);
    return fail(res, 500, 'INTERNAL_ERROR', '导入失败');
  }
};

const REQUIRED_IMPORT_COLUMNS = ['model', 'frameSize', 'power', 'voltage', 'rpm'];

module.exports = {
  getMotors,
  getRelatedMotors,
  importMotors,
  getMotorStats,
  getMotorById,
  addMotor,
  updateMotor,
  deleteMotor,
  exportMotors,
};
