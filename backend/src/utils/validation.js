// validation.js —— 入参校验与查询参数解析（前后端共用规则的唯一来源）
// 约定：所有校验失败返回 { ok:false, code, message, field }，控制器直接映射 400。

const SORT_MAP = {
  model_asc: { column: 'model', direction: 'ASC' },
  model_desc: { column: 'model', direction: 'DESC' },
  power_asc: { column: 'power', direction: 'ASC' },
  power_desc: { column: 'power', direction: 'DESC' },
  rpm_asc: { column: 'rpm', direction: 'ASC' },
  rpm_desc: { column: 'rpm', direction: 'DESC' },
  efficiency_asc: { column: 'efficiency', direction: 'ASC' },
  efficiency_desc: { column: 'efficiency', direction: 'DESC' },
  current_asc: { column: 'current', direction: 'ASC' },
  current_desc: { column: 'current', direction: 'DESC' },
  noise_asc: { column: 'noise', direction: 'ASC' },
  noise_desc: { column: 'noise', direction: 'DESC' },
};

const REQUIRED_FIELDS = ['model', 'frameSize', 'power', 'voltage', 'rpm'];

const STRING_RULES = {
  model: { max: 64, label: '型号' },
  frameSize: { max: 32, label: '机座号' },
  ip: { max: 16, label: '防护等级' },
  insulation: { max: 8, label: '绝缘等级' },
  mounting: { max: 32, label: '安装方式' },
  connection: { max: 16, label: '接法' },
  description: { max: 1000, label: '描述', nullable: true },
  imageUrl: { max: 600, label: '图片地址', nullable: true, url: true },
};

const NUMBER_RULES = {
  power: { gt: 0, label: '功率' },
  voltage: { gt: 0, integer: true, label: '电压' },
  rpm: { gt: 0, integer: true, label: '转速' },
  efficiency: { min: 0, max: 100, label: '效率' },
  current: { min: 0, label: '额定电流' },
  powerFactor: { min: 0, max: 1, label: '功率因数' },
  frequency: { min: 1, max: 400, integer: true, label: '频率' },
  poles: { min: 1, max: 60, integer: true, label: '极数' },
  weight: { min: 0, label: '重量' },
  lockedRotorTorque: { min: 0, label: '堵转转矩倍数' },
  maxTorque: { min: 0, label: '最大转矩倍数' },
  startingCurrent: { min: 0, label: '起动电流倍数' },
  noise: { min: 0, max: 200, integer: true, label: '噪声' },
};

const FILTER_NUMBER_FIELDS = [
  'power_min', 'power_max', 'rpm_min', 'rpm_max', 'voltage',
  'efficiency_min', 'efficiency_max', 'current_min', 'current_max',
  'powerFactor_min', 'powerFactor_max', 'noise_min', 'noise_max',
  'poles', 'frequency',
];

const NON_NEGATIVE_FILTERS = FILTER_NUMBER_FIELDS.filter((key) => key !== 'powerFactor_min' && key !== 'powerFactor_max');
const FILTER_STRING_FIELDS = ['frameSize', 'model', 'description', 'ip', 'insulation', 'mounting', 'connection'];
const RANGE_PAIRS = [
  ['power_min', 'power_max'],
  ['rpm_min', 'rpm_max'],
  ['efficiency_min', 'efficiency_max'],
  ['current_min', 'current_max'],
  ['powerFactor_min', 'powerFactor_max'],
  ['noise_min', 'noise_max'],
];

const fail = (message, field, code = 'VALIDATION_ERROR') => ({ ok: false, code, message, field });

function isPlainNumberInput(value) {
  return typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
}

function validateUrl(value) {
  if (value.startsWith('/')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (error) {
    return false;
  }
}

/**
 * 校验并归一化电机写入数据
 * @param {object} data 请求体
 * @param {{partial?: boolean}} options partial=true 表示部分更新（仅校验出现的字段）
 */
function validateMotorPayload(data, { partial = false } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return fail('请求体必须是 JSON 对象', null);
  }

  const value = {};

  // ---------- 必填 ----------
  if (!partial) {
    for (const field of REQUIRED_FIELDS) {
      if (data[field] === undefined || data[field] === null || data[field] === '') {
        return fail(`缺少必填字段：${field}`, field, 'MISSING_FIELD');
      }
    }
  }

  // ---------- 字符串 ----------
  for (const [field, rule] of Object.entries(STRING_RULES)) {
    if (data[field] === undefined) continue;
    const raw = data[field];
    if (raw === null || raw === '') {
      if (!rule.nullable) return fail(`${rule.label}不能为空`, field);
      value[field] = null;
      continue;
    }
    if (typeof raw !== 'string') return fail(`${rule.label}必须是字符串`, field);
    const trimmed = raw.trim();
    if (!trimmed) {
      if (!rule.nullable) return fail(`${rule.label}不能为空`, field);
      value[field] = null;
      continue;
    }
    if (trimmed.length > rule.max) {
      return fail(`${rule.label}长度不能超过 ${rule.max} 个字符`, field);
    }
    if (rule.url && !validateUrl(trimmed)) {
      return fail('图片地址必须是 http(s):// 或 / 开头的相对路径', field);
    }
    value[field] = trimmed;
  }

  // ---------- 数字 ----------
  for (const [field, rule] of Object.entries(NUMBER_RULES)) {
    if (data[field] === undefined) continue;
    const raw = data[field];

    if (raw === null || raw === '') {
      // 非必填数字允许显式清空
      if (REQUIRED_FIELDS.includes(field)) return fail(`${rule.label}不能为空`, field);
      value[field] = null;
      continue;
    }
    if (typeof raw === 'boolean' || typeof raw === 'object' || !isPlainNumberInput(raw)) {
      return fail(`${rule.label}必须是数字`, field);
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) return fail(`${rule.label}必须是有效数字`, field);
    if (rule.integer && !Number.isInteger(num)) return fail(`${rule.label}必须是整数`, field);
    if (rule.gt !== undefined && num <= rule.gt) return fail(`${rule.label}必须大于 ${rule.gt}`, field);
    if (rule.min !== undefined && num < rule.min) return fail(`${rule.label}不能小于 ${rule.min}`, field);
    if (rule.max !== undefined && num > rule.max) return fail(`${rule.label}不能大于 ${rule.max}`, field);
    value[field] = num;
  }

  // ---------- 过滤未知字段（避免请求体污染） ----------
  const allowed = new Set([...Object.keys(STRING_RULES), ...Object.keys(NUMBER_RULES)]);
  const unknown = Object.keys(data).filter((key) => !allowed.has(key));

  if (!partial && value.frequency === undefined) value.frequency = 50;

  return { ok: true, value, unknown };
}

/**
 * 解析列表筛选 query
 * @returns {{ok:true, filters:object}|{ok:false,code:string,message:string}}
 */
function parseFilterQuery(query = {}) {
  const filters = {};

  // 兼容旧参数：power / rpm 精确匹配 → 转成区间
  for (const legacy of ['power', 'rpm']) {
    if (query[legacy] !== undefined && query[legacy] !== '') {
      const num = Number(query[legacy]);
      if (!Number.isFinite(num)) return fail(`参数 ${legacy} 必须是数字`, legacy);
      filters[`${legacy}_min`] = num;
      filters[`${legacy}_max`] = num;
    }
  }

  for (const field of FILTER_NUMBER_FIELDS) {
    if (query[field] === undefined || query[field] === '') continue;
    const num = Number(query[field]);
    if (!Number.isFinite(num)) return fail(`参数 ${field} 必须是数字`, field);
    filters[field] = num;
  }

  for (const field of NON_NEGATIVE_FILTERS) {
    if (filters[field] !== undefined && filters[field] < 0) {
      return fail(`参数 ${field} 不能为负数`, field);
    }
  }
  for (const field of ['powerFactor_min', 'powerFactor_max']) {
    if (filters[field] !== undefined && (filters[field] < 0 || filters[field] > 1)) {
      return fail('功率因数必须在 0 到 1 之间', field);
    }
  }
  for (const [minKey, maxKey] of RANGE_PAIRS) {
    if (filters[minKey] !== undefined && filters[maxKey] !== undefined && filters[minKey] > filters[maxKey]) {
      return fail(`参数 ${minKey} 不能大于 ${maxKey}`, minKey);
    }
  }

  for (const field of FILTER_STRING_FIELDS) {
    const raw = query[field];
    if (raw === undefined || raw === null) continue;
    if (typeof raw !== 'string') return fail(`参数 ${field} 必须是字符串`, field);
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.length > 100) return fail(`参数 ${field} 过长（最多 100 字符）`, field);
    filters[field] = trimmed;
  }

  if (query.sortBy) {
    if (typeof query.sortBy !== 'string' || !SORT_MAP[query.sortBy]) {
      return fail('不支持的排序字段', 'sortBy');
    }
    filters.sortBy = query.sortBy;
  }

  return { ok: true, filters };
}

/**
 * 解析分页参数；未传 page/pageSize 时返回 paged:false（保持向后兼容：返回全量）
 */
function parsePagination(query = {}, { defaultSize = 12, maxSize = 100 } = {}) {
  const hasPage = query.page !== undefined && query.page !== '';
  const hasSize = query.pageSize !== undefined && query.pageSize !== '';
  if (!hasPage && !hasSize) return { paged: false };

  const page = hasPage ? Number(query.page) : 1;
  const pageSize = hasSize ? Number(query.pageSize) : defaultSize;
  if (!Number.isInteger(page) || page < 1) return { error: fail('参数 page 必须是大于 0 的整数', 'page') };
  if (!Number.isInteger(pageSize) || pageSize < 1) return { error: fail('参数 pageSize 必须是大于 0 的整数', 'pageSize') };
  if (pageSize > maxSize) return { error: fail(`参数 pageSize 不能超过 ${maxSize}`, 'pageSize') };
  return { paged: true, page, pageSize };
}

module.exports = {
  SORT_MAP,
  REQUIRED_FIELDS,
  STRING_RULES,
  NUMBER_RULES,
  validateMotorPayload,
  parseFilterQuery,
  parsePagination,
};
