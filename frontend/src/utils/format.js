/**
 * format.js
 * 数字 / 单位 / 参数格式化工具（按当前语言环境格式化数字）
 */
import { MOTOR_FIELDS } from './constants';

/** 空值占位符 */
export const EMPTY = '—';

const FIELD_MAP = MOTOR_FIELDS.reduce((acc, field) => {
  acc[field.key] = field;
  return acc;
}, {});

function currentLocale() {
  const lang = typeof document !== 'undefined' ? document.documentElement.lang : 'zh-CN';
  return lang && lang.startsWith('en') ? 'en-US' : 'zh-CN';
}

/**
 * 数字格式化：null/undefined/'' 显示占位符
 * @param {number|string|null|undefined} value
 * @param {number} digits 最大小数位
 */
export function formatNumber(value, digits = 1) {
  if (value === null || value === undefined || value === '') return EMPTY;
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return n.toLocaleString(currentLocale(), { maximumFractionDigits: digits });
}

/** 带单位格式化 */
export function formatWithUnit(value, unit, digits = 1) {
  const formatted = formatNumber(value, digits);
  if (formatted === EMPTY) return EMPTY;
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatPercent(value, digits = 1) {
  return formatWithUnit(value, '%', digits);
}

export function formatFactor(value) {
  return formatNumber(value, 2);
}

/**
 * 按字段元数据格式化（单位来自 constants，避免各处重复写死）
 * @param {object} motor
 * @param {string} key
 */
export function formatMotorField(motor, key) {
  const value = motor?.[key];
  if (value === null || value === undefined || value === '') return EMPTY;

  const meta = FIELD_MAP[key];
  const unit = meta?.unit;
  const digits = key === 'powerFactor' ? 2 : unit === 'V' || unit === 'rpm' || unit === 'Hz' || unit === 'dB' ? 0 : 1;

  if (typeof value === 'number') return formatWithUnit(value, unit, digits);
  return String(value);
}

/** 日期时间格式化（后台"创建时间"等场景） */
export function formatDateTime(value) {
  if (!value) return EMPTY;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return EMPTY;
  return date.toLocaleString(currentLocale(), { hour12: false });
}
