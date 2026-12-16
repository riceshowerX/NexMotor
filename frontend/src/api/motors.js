/**
 * api/motors.js
 * 电机相关接口封装（与后端 routes/motorRoutes.js 一一对应）
 */
import client from './client';

/** 列表 / 筛选 / 排序 / 分页 */
export function fetchMotors(params = {}, config = {}) {
  return client.get('/motors', { params, ...config });
}

/** 聚合统计（首页展示，不受分页限制） */
export function fetchMotorStats(config = {}) {
  return client.get('/motors/stats', config);
}

/** 详情 */
export function fetchMotor(id, config = {}) {
  return client.get(`/motors/${id}`, config);
}

/** 新增（需登录） */
export function createMotor(payload) {
  return client.post('/motors', payload);
}

/** 更新（需登录，payload 中显式 null 表示清空字段） */
export function updateMotor(id, payload) {
  return client.put(`/motors/${id}`, payload);
}

/** 删除（需登录） */
export function deleteMotor(id) {
  return client.delete(`/motors/${id}`);
}

/** 相关型号（详情页「同类推荐」） */
export function fetchRelatedMotors(id, limit = 4) {
  return client.get(`/motors/${id}/related`, { params: { limit } });
}

/**
 * 下载 CSV：用 blob 取回，配合统一错误处理（直接 window.location 会在出错时把用户甩到 JSON 页面）
 * @returns {Promise<{blob: Blob, filename: string}>}
 */
export async function downloadMotorsCsv(params = {}) {
  const response = await client.get('/motors/export', {
    params,
    responseType: 'blob',
    timeout: 30000,
    returnFullResponse: true,
  });

  const disposition = response.headers?.['content-disposition'] || '';
  const matched = disposition.match(/filename="?([^";]+)"?/);
  return {
    blob: response.data,
    filename: matched ? matched[1] : 'nexmotor-motors.csv',
  };
}

/**
 * CSV 批量导入
 * @param {string} csv 文件文本
 * @param {{dryRun?: boolean}} options dryRun=true 只校验不写库
 */
export function importMotorsCsv(csv, { dryRun = false } = {}) {
  return client.post('/motors/import', csv, {
    headers: { 'Content-Type': 'text/csv' },
    params: dryRun ? { dryRun: 1 } : undefined,
    timeout: 60000,
  });
}

/** 按 id 批量取详情（对比页用；个别失败不影响整体，返回 {motors, missing}） */
export async function fetchMotorsByIds(ids = []) {
  const results = await Promise.allSettled(ids.map((id) => fetchMotor(id).then((res) => res.data)));
  const motors = [];
  const missing = [];

  results.forEach((result, index) => {
    if (result.status === 'fulfilled' && result.value) {
      motors.push(result.value);
    } else {
      missing.push(ids[index]);
    }
  });

  return { motors, missing };
}
