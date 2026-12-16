/* eslint-disable react-refresh/only-export-components -- Provider 与配套 hook 刻意同文件，避免为了 Fast Refresh 拆碎上下文 */
/**
 * context/AuthContext.jsx
 * 全局登录状态。
 * - 启动时用 localStorage 中的 token 拉取 /auth/me 恢复会话；
 * - 监听 api/client 抛出的 AUTH_EXPIRED_EVENT（仅真正的登录态失效），自动清除本地状态；
 * - 不再使用整页跳转，交给 ProtectedRoute 完成路由级重定向。
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../api/auth';
import { AUTH_EXPIRED_EVENT } from '../api/client';
import { STORAGE_KEYS } from '../utils/constants';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEYS.token));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(STORAGE_KEYS.token)));

  const clearSession = useCallback(() => {
    localStorage.removeItem(STORAGE_KEYS.token);
    setToken(null);
    setUser(null);
    setLoading(false);
  }, []);

  // 恢复会话
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEYS.token);
    if (!stored) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    authApi
      .fetchCurrentUser()
      .then((res) => {
        if (active) setUser(res.user);
      })
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [clearSession]);

  // 令牌被吊销（改密 / 过期 / 账号删除）
  useEffect(() => {
    const handler = () => clearSession();
    window.addEventListener(AUTH_EXPIRED_EVENT, handler);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handler);
  }, [clearSession]);

  const login = useCallback(async (username, password) => {
    const res = await authApi.login(username, password);
    localStorage.setItem(STORAGE_KEYS.token, res.token);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      // 退出登录失败不影响本地清理
    }
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      isAuthenticated: Boolean(token),
      isAdmin: user?.role === 'admin',
      login,
      logout,
      clearSession,
    }),
    [token, user, loading, login, logout, clearSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth 必须在 AuthProvider 内使用');
  return context;
}
