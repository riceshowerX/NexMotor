// logger.js —— 轻量分级日志（无第三方依赖）
// 输出格式：2026-01-01T00:00:00.000Z  INFO  message {json}
const config = require('../config');

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const current = LEVELS[config.logLevel] !== undefined ? LEVELS[config.logLevel] : LEVELS.info;

function serialize(meta) {
  if (meta === undefined) return '';
  if (meta instanceof Error) return ` ${meta.stack || meta.message}`;
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch (e) {
    return ` ${String(meta)}`;
  }
}

function write(level, message, meta) {
  if (LEVELS[level] > current) return;
  const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} ${message}${serialize(meta)}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

module.exports = {
  error: (msg, meta) => write('error', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  debug: (msg, meta) => write('debug', msg, meta),
};
