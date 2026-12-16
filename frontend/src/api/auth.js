/**
 * api/auth.js
 * 认证接口封装
 */
import client from './client';

export function login(username, password) {
  return client.post('/auth/login', { username, password });
}

export function fetchCurrentUser(config = {}) {
  return client.get('/auth/me', config);
}

export function changePassword(oldPassword, newPassword) {
  return client.post('/auth/change-password', { oldPassword, newPassword });
}

export function logout() {
  return client.post('/auth/logout');
}
