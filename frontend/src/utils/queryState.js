/**
 * utils/queryState.js
 * 把筛选/排序/分页状态与 URL 查询参数互转，让「筛选结果」可以被收藏和分享。
 *
 * 约定：
 * - URL 里的参数名与后端 /api/motors 完全一致（power_min、voltage、sortBy、page）；
 * - 默认值不写进 URL，保持链接干净；
 * - 只接受白名单内的参数，其它 query 原样忽略，避免脏参数影响请求。
 */
import { FILTER_DEFINITIONS, SORT_OPTIONS, createInitialFilters } from './constants';

const SORT_VALUES = new Set(SORT_OPTIONS.map((option) => option.value));
const NUMBER_KEYS = new Set(
  FILTER_DEFINITIONS.flatMap((def) => {
    if (def.type === 'range') return [def.minKey, def.maxKey];
    return def.type === 'number' ? [def.queryKey] : [];
  })
);

const SELECT_KEYS = new Set(
  FILTER_DEFINITIONS.filter((def) => def.type === 'select').map((def) => def.queryKey)
);

/** 后端 query（power_min 等）→ 前端 filters（power: {min}） */
export function queryToFilters(query = {}) {
  const filters = createInitialFilters();

  FILTER_DEFINITIONS.forEach((def) => {
    if (def.type === 'range') {
      const min = query[def.minKey];
      const max = query[def.maxKey];
      const next = {};
      if (min !== undefined && min !== '') next.min = Number(min);
      if (max !== undefined && max !== '') next.max = Number(max);
      if (Object.keys(next).length > 0) filters[def.key] = next;
      return;
    }

    const value = query[def.queryKey];
    if (value === undefined || value === '') return;

    if (def.type === 'number') {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) filters[def.key] = numeric;
      return;
    }
    if (def.type === 'select' && SELECT_KEYS.has(def.queryKey)) {
      // 下拉值是数字或字符串，按选项原类型还原
      const matched = def.options.find((option) => String(option) === String(value));
      filters[def.key] = matched !== undefined ? matched : value;
      return;
    }
    filters[def.key] = value;
  });

  return filters;
}

/** 前端 filters → 后端 query */
export function filtersToQuery(filters) {
  const query = {};

  FILTER_DEFINITIONS.forEach((def) => {
    const value = filters[def.key];
    if (value === undefined || value === null || value === '') return;

    if (def.type === 'range') {
      const min = value?.min;
      const max = value?.max;
      if (min !== undefined && min !== null && min !== '') query[def.minKey] = String(min);
      if (max !== undefined && max !== null && max !== '') query[def.maxKey] = String(max);
      return;
    }
    if (typeof value === 'string' && value.trim() === '') return;
    query[def.queryKey] = String(value).trim();
  });

  return query;
}

/** 从 URLSearchParams 还原列表页状态 */
export function parseListState(searchParams) {
  const raw = {};
  searchParams.forEach((value, key) => {
    raw[key] = value;
  });

  // 只保留白名单参数，防止手改链接带入奇怪字段
  const filtered = {};
  Object.entries(raw).forEach(([key, value]) => {
    if (NUMBER_KEYS.has(key) || SELECT_KEYS.has(key) || key === 'model' || key === 'description') {
      filtered[key] = value;
    }
  });

  const sortBy = SORT_VALUES.has(raw.sortBy) ? raw.sortBy : 'model_asc';
  const page = Math.max(1, Number.parseInt(raw.page, 10) || 1);

  return { filters: queryToFilters(filtered), sortBy, page };
}

/** 列表页状态 → URLSearchParams（默认值省略，链接保持简短） */
export function buildListSearch(filters, sortBy, page) {
  const params = new URLSearchParams();
  const query = filtersToQuery(filters);

  Object.entries(query).forEach(([key, value]) => {
    params.set(key, value);
  });
  if (sortBy && sortBy !== 'model_asc') params.set('sortBy', sortBy);
  if (page && page > 1) params.set('page', String(page));

  return params;
}

/** 对比页分享链接：/compare?ids=1,2,3 */
export function parseCompareIds(searchParams) {
  const raw = searchParams.get('ids');
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => Number.parseInt(item, 10))
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 3);
}
