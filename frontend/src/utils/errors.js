/**
 * errors.js
 * 后端错误码 → 前端提示文案 的映射。
 * 后端统一返回 { success:false, code, message, field }，
 * 前端优先按 code 取本地化文案，未知 code 才回退到后端 message。
 */

export const ERROR_MESSAGE_KEYS = {
  // 校验类
  VALIDATION_ERROR: 'errors.validation',
  MISSING_FIELD: 'errors.validation',
  EMPTY_PAYLOAD: 'errors.validation',
  INVALID_ID: 'errors.invalidId',
  INVALID_JSON: 'errors.invalidJson',
  PAYLOAD_TOO_LARGE: 'errors.payloadTooLarge',
  WEAK_PASSWORD: 'auth.changePassword.minLength',

  // 资源类
  NOT_FOUND: 'errors.notFound',
  DUPLICATE_MODEL: 'errors.duplicateModel',

  // 认证类
  UNAUTHORIZED: 'errors.unauthorized',
  TOKEN_INVALID: 'errors.unauthorized',
  TOKEN_EXPIRED: 'errors.sessionExpired',
  TOKEN_REVOKED: 'errors.sessionExpired',
  USER_NOT_FOUND: 'errors.unauthorized',
  FORBIDDEN: 'errors.forbidden',
  INVALID_CREDENTIALS: 'auth.loginFailed',
  INVALID_OLD_PASSWORD: 'auth.changePassword.oldWrong',
  SAME_PASSWORD: 'auth.changePassword.sameAsOld',

  // 限流 / 服务端
  RATE_LIMITED: 'errors.rateLimited',
  TOO_MANY_ATTEMPTS: 'errors.tooManyAttempts',
  INTERNAL_ERROR: 'errors.generic',
  SERVER_MISCONFIGURED: 'errors.generic',
  NETWORK_ERROR: 'errors.network',
};

/**
 * 把 axios 错误转换成可展示的文案
 * @param {unknown} error
 * @param {(key:string, options?:object)=>string} t i18next 的 t
 * @param {string} [fallbackKey]
 */
export function resolveErrorMessage(error, t, fallbackKey = 'errors.generic') {
  if (!error) return t(fallbackKey);

  const code = error.code || error.response?.data?.code;
  const key = code ? ERROR_MESSAGE_KEYS[code] : null;
  if (key) return t(key);

  // 后端返回了可读文案（旧接口或未覆盖的 code）
  const serverMessage = error.response?.data?.message || error.message;
  if (serverMessage && !/^Request failed/i.test(serverMessage)) return serverMessage;

  return t(fallbackKey);
}
