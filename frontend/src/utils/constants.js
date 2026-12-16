/**
 * constants.js
 * 全局常量：筛选字段定义、排序选项、电机字段元数据与分组、单位映射
 */

/** 筛选面板字段定义（14 个筛选参数 + 型号/描述关键字）
 *  key        : 前端 filters 状态中的键
 *  type       : range(区间) | number(数字) | text(文本) | select(下拉)
 *  queryKey   : 映射到后端 GET /api/motors 的 query 参数
 *  minKey/maxKey: range 类型映射的 min/max 参数
 */
export const FILTER_DEFINITIONS = [
  { key: 'power', type: 'range', minKey: 'power_min', maxKey: 'power_max', labelKey: 'catalog.filter.power', placeholder: 'kW', step: 0.1 },
  { key: 'voltage', type: 'number', queryKey: 'voltage', labelKey: 'catalog.filter.voltage', placeholder: 'V', step: 10, min: 0 },
  { key: 'rpm', type: 'range', minKey: 'rpm_min', maxKey: 'rpm_max', labelKey: 'catalog.filter.rpm', placeholder: 'rpm', step: 10 },
  { key: 'frameSize', type: 'text', queryKey: 'frameSize', labelKey: 'catalog.filter.frameSize', placeholder: 'catalog.filter.placeholder.input' },
  { key: 'efficiencyMin', type: 'number', queryKey: 'efficiency_min', labelKey: 'catalog.filter.efficiencyMin', placeholder: '%', step: 0.1, min: 0, max: 100 },
  { key: 'poles', type: 'select', queryKey: 'poles', labelKey: 'catalog.filter.poles', options: [2, 4, 6, 8, 10, 12] },
  { key: 'frequency', type: 'select', queryKey: 'frequency', labelKey: 'catalog.filter.frequency', options: [50, 60] },
  { key: 'ip', type: 'text', queryKey: 'ip', labelKey: 'catalog.filter.ip', placeholder: 'catalog.filter.placeholder.input' },
  { key: 'insulation', type: 'select', queryKey: 'insulation', labelKey: 'catalog.filter.insulation', options: ['B', 'F', 'H'] },
  { key: 'mounting', type: 'select', queryKey: 'mounting', labelKey: 'catalog.filter.mounting', options: ['IM B3', 'IM B5', 'IM B35', 'IM V1', 'IM V3', 'IM B14', 'IM B34'] },
  { key: 'connection', type: 'select', queryKey: 'connection', labelKey: 'catalog.filter.connection', options: ['Y', 'Delta'] },
  { key: 'current', type: 'range', minKey: 'current_min', maxKey: 'current_max', labelKey: 'catalog.filter.current', placeholder: 'A', step: 0.1 },
  { key: 'powerFactorMin', type: 'number', queryKey: 'powerFactor_min', labelKey: 'catalog.filter.powerFactorMin', step: 0.01, min: 0, max: 1 },
  { key: 'noiseMax', type: 'number', queryKey: 'noise_max', labelKey: 'catalog.filter.noiseMax', placeholder: 'dB', step: 1, min: 0 },
  { key: 'model', type: 'text', queryKey: 'model', labelKey: 'catalog.filter.model', placeholder: 'catalog.filter.placeholder.input' },
  { key: 'description', type: 'text', queryKey: 'description', labelKey: 'catalog.filter.description', placeholder: 'catalog.filter.placeholder.input' },
];

/** 首屏直接展示的常用筛选（其余收进「更多筛选」） */
export const PRIMARY_FILTER_KEYS = ['power', 'voltage', 'rpm', 'frameSize', 'efficiencyMin', 'model'];

/**
 * 生成一份全新的筛选初始值。
 * 注意：空区间必须是新对象，否则 reset 后多个状态会共享同一个 {} 引用，
 * 一旦有人原地改 min/max 就会污染全局默认值。
 */
export function createInitialFilters() {
  return {
    power: {},
    voltage: null,
    rpm: {},
    frameSize: '',
    efficiencyMin: null,
    poles: null,
    frequency: null,
    ip: '',
    insulation: null,
    mounting: null,
    connection: null,
    current: {},
    powerFactorMin: null,
    noiseMax: null,
    model: '',
    description: '',
  };
}

/** @deprecated 只读用途；需要可变副本请用 createInitialFilters() */
export const INITIAL_FILTERS = {
  power: {},
  voltage: null,
  rpm: {},
  frameSize: '',
  efficiencyMin: null,
  poles: null,
  frequency: null,
  ip: '',
  insulation: null,
  mounting: null,
  connection: null,
  current: {},
  powerFactorMin: null,
  noiseMax: null,
  model: '',
  description: '',
};

/** 统计已生效的筛选条件数量（空字符串 / null / 空区间都算未启用） */
export function countActiveFilters(filters = {}) {
  return Object.entries(filters).reduce((count, [, value]) => {
    if (value === null || value === undefined || value === '') return count;
    if (typeof value === 'object') {
      const hasValue = Object.values(value).some((item) => item !== null && item !== undefined && item !== '');
      return hasValue ? count + 1 : count;
    }
    return count + 1;
  }, 0);
}

/** 排序选项（值对应后端白名单 SORT_MAP） */
export const SORT_OPTIONS = [
  { value: 'model_asc', labelKey: 'catalog.sort.modelAsc' },
  { value: 'power_asc', labelKey: 'catalog.sort.powerAsc' },
  { value: 'power_desc', labelKey: 'catalog.sort.powerDesc' },
  { value: 'rpm_asc', labelKey: 'catalog.sort.rpmAsc' },
  { value: 'rpm_desc', labelKey: 'catalog.sort.rpmDesc' },
  { value: 'efficiency_desc', labelKey: 'catalog.sort.efficiencyDesc' },
  { value: 'noise_asc', labelKey: 'catalog.sort.noiseAsc' },
];

/** 电机字段元数据（后台表单 / 详情参数表共用）
 *  required : 后端必填校验（model/frameSize/power/voltage/rpm）
 *  min/max  : 数字范围（与后端 validation.js 保持一致）
 *  exclusiveMin: 必须为正数
 *  unit     : 展示单位（详情 / 对比页）
 */
export const MOTOR_FIELDS = [
  { key: 'model', type: 'string', required: true, max: 64, labelKey: 'detail.field.model' },
  { key: 'frameSize', type: 'string', required: true, max: 32, labelKey: 'detail.field.frameSize' },
  { key: 'power', type: 'number', required: true, labelKey: 'detail.field.power', exclusiveMin: true, unit: 'kW' },
  { key: 'voltage', type: 'number', required: true, integer: true, labelKey: 'detail.field.voltage', exclusiveMin: true, unit: 'V' },
  { key: 'current', type: 'number', labelKey: 'detail.field.current', min: 0, unit: 'A' },
  { key: 'rpm', type: 'number', required: true, integer: true, labelKey: 'detail.field.rpm', exclusiveMin: true, unit: 'rpm' },
  { key: 'efficiency', type: 'number', labelKey: 'detail.field.efficiency', min: 0, max: 100, unit: '%' },
  { key: 'powerFactor', type: 'number', labelKey: 'detail.field.powerFactor', min: 0, max: 1, step: 0.01 },
  { key: 'frequency', type: 'number', integer: true, labelKey: 'detail.field.frequency', min: 1, max: 400, unit: 'Hz' },
  { key: 'poles', type: 'number', integer: true, labelKey: 'detail.field.poles', min: 1, max: 60 },
  { key: 'ip', type: 'string', max: 16, labelKey: 'detail.field.ip' },
  { key: 'insulation', type: 'string', max: 8, labelKey: 'detail.field.insulation' },
  { key: 'mounting', type: 'string', max: 32, labelKey: 'detail.field.mounting' },
  { key: 'weight', type: 'number', labelKey: 'detail.field.weight', min: 0, unit: 'kg' },
  { key: 'connection', type: 'string', max: 16, labelKey: 'detail.field.connection' },
  { key: 'lockedRotorTorque', type: 'number', labelKey: 'detail.field.lockedRotorTorque', min: 0 },
  { key: 'maxTorque', type: 'number', labelKey: 'detail.field.maxTorque', min: 0 },
  { key: 'startingCurrent', type: 'number', labelKey: 'detail.field.startingCurrent', min: 0 },
  { key: 'noise', type: 'number', integer: true, labelKey: 'detail.field.noise', min: 0, max: 200, unit: 'dB' },
  { key: 'description', type: 'string', max: 1000, labelKey: 'detail.field.description', textarea: true },
  { key: 'imageUrl', type: 'string', max: 600, labelKey: 'detail.field.imageUrl' },
];

/** 详情页参数分组：让 20 个参数不再挤成一张宽表 */
export const MOTOR_GROUPS = [
  {
    key: 'basic',
    titleKey: 'detail.groups.basic',
    fields: ['frameSize', 'power', 'voltage', 'current', 'rpm', 'frequency', 'poles'],
  },
  {
    key: 'performance',
    titleKey: 'detail.groups.performance',
    fields: ['efficiency', 'powerFactor', 'lockedRotorTorque', 'maxTorque', 'startingCurrent', 'noise'],
  },
  {
    key: 'mechanical',
    titleKey: 'detail.groups.mechanical',
    fields: ['ip', 'insulation', 'mounting', 'connection', 'weight'],
  },
];

/** 对比页展示顺序（型号与描述单独处理） */
export const COMPARE_FIELDS = [
  'frameSize', 'power', 'voltage', 'current', 'rpm', 'frequency', 'poles',
  'efficiency', 'powerFactor', 'lockedRotorTorque', 'maxTorque', 'startingCurrent', 'noise',
  'ip', 'insulation', 'mounting', 'connection', 'weight',
];

/** 需要渲染为下拉选择的字段（后台表单） */
export const SELECT_FIELD_OPTIONS = {
  poles: [2, 4, 6, 8, 10, 12],
  frequency: [50, 60],
  insulation: ['B', 'F', 'H'],
  mounting: ['IM B3', 'IM B5', 'IM B35', 'IM V1', 'IM V3', 'IM B14', 'IM B34'],
  connection: ['Y', 'Delta'],
  ip: ['IP23', 'IP44', 'IP54', 'IP55', 'IP65'],
};

/** URL 查询参数里允许出现的筛选键（用于可分享链接） */
export const URL_FILTER_PARAMS = FILTER_DEFINITIONS.flatMap((def) =>
  def.type === 'range' ? [def.minKey, def.maxKey] : [def.queryKey]
);

/** 单次最多对比数量 */
export const COMPARE_LIMIT = 3;

/** localStorage 键名 */
export const STORAGE_KEYS = {
  token: 'nexmotor_token',
  lang: 'nexmotor_lang',
  compare: 'nexmotor_compare',
};
