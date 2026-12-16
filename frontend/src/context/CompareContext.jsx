/* eslint-disable react-refresh/only-export-components -- Provider 与配套 hook 刻意同文件，避免为了 Fast Refresh 拆碎上下文 */
/**
 * context/CompareContext.jsx
 * 电机对比清单：跨页面共享 + localStorage 持久化，最多 3 台。
 * 存 { id, model } 而不只是 id，这样悬浮条无需再请求就能显示型号名。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { COMPARE_LIMIT, STORAGE_KEYS } from '../utils/constants';

const CompareContext = createContext(null);

function readStoredItems() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.compare);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => (typeof item === 'number' ? { id: item, model: `#${item}` } : item))
      .filter((item) => item && Number.isInteger(Number(item.id)) && Number(item.id) > 0)
      .map((item) => ({ id: Number(item.id), model: String(item.model || `#${item.id}`) }))
      .slice(0, COMPARE_LIMIT);
  } catch (error) {
    return [];
  }
}

export function CompareProvider({ children }) {
  const [items, setItems] = useState(readStoredItems);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.compare, JSON.stringify(items));
    } catch (error) {
      // 隐私模式下写入失败可忽略
    }
  }, [items]);

  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const isSelected = useCallback((id) => ids.includes(Number(id)), [ids]);

  const add = useCallback((id, model) => {
    const numericId = Number(id);
    let status = 'added';
    setItems((prev) => {
      if (prev.some((item) => item.id === numericId)) return prev;
      if (prev.length >= COMPARE_LIMIT) {
        status = 'full';
        return prev;
      }
      return [...prev, { id: numericId, model: model || `#${numericId}` }];
    });
    return status;
  }, []);

  const remove = useCallback((id) => {
    setItems((prev) => prev.filter((item) => item.id !== Number(id)));
  }, []);

  const toggle = useCallback(
    (id, model) => {
      const numericId = Number(id);
      if (ids.includes(numericId)) {
        remove(numericId);
        return 'removed';
      }
      if (ids.length >= COMPARE_LIMIT) return 'full';
      setItems((prev) => [...prev, { id: numericId, model: model || `#${numericId}` }]);
      return 'added';
    },
    [ids, remove]
  );

  const clear = useCallback(() => setItems([]), []);

  /**
   * 用一组 id 覆盖清单（分享链接 `?ids=` 用）
   * 型号名未知时先用 `#id` 占位，页面拉到数据后再交给 replaceNames 修正
   */
  const replaceAll = useCallback((nextIds) => {
    const unique = [];
    nextIds.forEach((id) => {
      const numericId = Number(id);
      if (Number.isInteger(numericId) && numericId > 0 && !unique.includes(numericId)) unique.push(numericId);
    });
    setItems(unique.slice(0, COMPARE_LIMIT).map((id) => ({ id, model: `#${id}` })));
  }, []);

  /** 拉到真实数据后回填型号名 */
  const replaceNames = useCallback((nameMap) => {
    setItems((prev) =>
      prev.map((item) =>
        nameMap[item.id] && nameMap[item.id] !== item.model ? { ...item, model: nameMap[item.id] } : item
      )
    );
  }, []);

  const value = useMemo(
    () => ({
      items,
      ids,
      count: items.length,
      limit: COMPARE_LIMIT,
      isSelected,
      add,
      remove,
      toggle,
      clear,
      replaceAll,
      replaceNames,
    }),
    [items, ids, isSelected, add, remove, toggle, clear, replaceAll, replaceNames]
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (!context) throw new Error('useCompare 必须在 CompareProvider 内使用');
  return context;
}
