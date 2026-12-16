/**
 * api/client.js
 * axios 实例：注入令牌、统一解包 { success, data }、统一错误对象。
 *
 * 约定：
 * - 只有真正的「登录态失效」才触发全局登出事件；
 * - 登录接口返回 401 属于「账号密码错误」，不触发登出（原实现会误踢用户）。
 */
import axios from 'axios';
import { STORAGE_KEYS } from '../utils/constants';

export const AUTH_EXPIRED_EVENT = 'nexmotor:auth-expired';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem(STORAGE_KEYS.token);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => (response.config?.returnFullResponse ? response : response.data),
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);

    const status = error.response?.status;
    const payload = error.response?.data;
    const url = error.config?.url || '';
    const isLoginRequest = url.includes('/auth/login');

    if (status === 401 && !isLoginRequest) {
      localStorage.removeItem(STORAGE_KEYS.token);
      window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT, { detail: { code: payload?.code } }));
    }

    const normalized = new Error(payload?.message || error.message || 'Network Error');
    normalized.code = payload?.code || (error.response ? 'UNKNOWN_ERROR' : 'NETWORK_ERROR');
    normalized.status = status;
    normalized.field = payload?.field;
    normalized.payload = payload;
    return Promise.reject(normalized);
  }
);

export default client;
