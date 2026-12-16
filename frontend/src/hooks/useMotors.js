/**
 * hooks/useMotors.js
 * 列表状态管理：筛选（防抖 300ms）+ 排序 + 服务端分页 + 请求取消
 *
 * 与旧实现的区别：
 * - 分页交给后端（LIMIT/OFFSET），不再一次性拉全量；
 * - 筛选/排序变化自动回到第 1 页，且不会触发两次请求；
 * - 组件卸载或参数变化时取消在途请求，避免竞态覆盖。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchMotors } from '../api/motors';
import { FILTER_DEFINITIONS, createInitialFilters } from '../utils/constants';

/** 把前端筛选状态转成后端 query 参数 */
export function buildMotorQuery(filters, sortBy) {
  const query = {};

  FILTER_DEFINITIONS.forEach((def) => {
    const value = filters[def.key];
    if (value === undefined || value === null || value === '') return;

    if (def.type === 'range') {
      const min = value.min;
      const max = value.max;
      if (min !== undefined && min !== null && min !== '') query[def.minKey] = min;
      if (max !== undefined && max !== null && max !== '') query[def.maxKey] = max;
      return;
    }
    if (typeof value === 'string' && value.trim() === '') return;
    query[def.queryKey] = typeof value === 'string' ? value.trim() : value;
  });

  if (sortBy) query.sortBy = sortBy;
  return query;
}

function useDebouncedValue(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export default function useMotors({ pageSize = 12, initialState = null } = {}) {
  const [filters, setFilters] = useState(() => initialState?.filters || createInitialFilters());
  const [sortBy, setSortBy] = useState(initialState?.sortBy || 'model_asc');
  const [page, setPage] = useState(initialState?.page || 1);
  const [reloadKey, setReloadKey] = useState(0);

  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const debouncedFilters = useDebouncedValue(filters, 300);
  const query = useMemo(() => buildMotorQuery(debouncedFilters, sortBy), [debouncedFilters, sortBy]);
  const queryKey = JSON.stringify(query);
  const pageQueryKey = useRef(queryKey);

  useEffect(() => {
    // 筛选/排序变化时先回到第 1 页，本次不请求，避免用旧页码打出一次无效请求
    if (pageQueryKey.current !== queryKey) {
      pageQueryKey.current = queryKey;
      if (page !== 1) {
        setPage(1);
        return undefined;
      }
    }

    const controller = new AbortController();
    let active = true;

    setLoading(true);
    setError(null);

    fetchMotors({ ...query, page, pageSize }, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setData(res.data || []);
        setTotal(res.total || 0);
      })
      .catch((err) => {
        if (!active || err.code === 'ERR_CANCELED') return;
        setError(err);
        setData([]);
        setTotal(0);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, page, pageSize, reloadKey]);

  const updateFilter = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(createInitialFilters());
    setSortBy('model_asc');
    setPage(1);
  }, []);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  return {
    filters,
    sortBy,
    setSortBy,
    updateFilter,
    resetFilters,
    data,
    total,
    page,
    pageSize,
    setPage,
    loading,
    error,
    reload,
    query,
  };
}
