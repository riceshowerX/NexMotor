// test/api.test.js —— 后端集成测试（node:test + supertest）
// 覆盖：鉴权 / 校验 / 分页 / 筛选 / CRUD / 导出 / 令牌吊销 / 限流 / 错误码
'use strict';

const fs = require('fs');
const path = require('path');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// ==================== 环境变量（必须在 require 任何 src 模块之前设置） ====================
const TEST_DB = path.resolve(__dirname, 'test.db');
process.env.NODE_ENV = 'test';
process.env.DB_PATH = TEST_DB;
process.env.JWT_SECRET = 'test-secret-key-0123456789-abcdefghijklmnopqrstuvwxyz';
process.env.ADMIN_PASSWORD = 'TestAdminPass123!';
process.env.LOGIN_FAIL_MAX = '5';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.LOG_LEVEL = 'error';

const request = require('supertest');
const { initializeDatabase, closeDatabase } = require('../src/models/db');
const { app } = require('../src/server');
const { loginGuard } = require('../src/middleware/rateLimit');

let token = '';
const createdIds = [];

function removeTestDb() {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${TEST_DB}${suffix}`;
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
}

const auth = (req) => req.set('Authorization', `Bearer ${token}`);

before(async () => {
  removeTestDb();
  await initializeDatabase();

  const res = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'TestAdminPass123!' });
  assert.equal(res.status, 200, '初始管理员登录应成功');
  token = res.body.token;
});

after(async () => {
  await closeDatabase();
  removeTestDb();
});

// ==================== 基础 ====================
test('GET /health 返回 ok', async () => {
  const res = await request(app).get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
});

test('响应头启用安全头且不暴露 x-powered-by', async () => {
  const res = await request(app).get('/api/motors');
  assert.equal(res.headers['x-powered-by'], undefined);
  assert.ok(res.headers['x-request-id']);
  assert.ok(res.headers['x-content-type-options']);
});

test('未知 API 路由返回 JSON 404', async () => {
  const res = await request(app).get('/api/not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.code, 'NOT_FOUND');
});

test('非法 JSON 请求体返回 400 INVALID_JSON', async () => {
  const res = await request(app)
    .post('/api/auth/login')
    .set('Content-Type', 'application/json')
    .send('{bad json');
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'INVALID_JSON');
});

test('超大请求体返回 413', async () => {
  const res = await request(app)
    .post('/api/motors')
    .set('Authorization', `Bearer ${token}`)
    .send({ model: 'x'.repeat(2 * 1024 * 1024), frameSize: 'X', power: 1, voltage: 380, rpm: 1000 });
  assert.equal(res.status, 413);
  assert.equal(res.body.code, 'PAYLOAD_TOO_LARGE');
});

// ==================== 列表 / 筛选 / 分页 ====================
test('GET /api/motors 返回全部种子数据', async () => {
  const res = await request(app).get('/api/motors');
  assert.equal(res.status, 200);
  assert.ok(res.body.total >= 6);
  assert.equal(res.body.data.length, res.body.total);
});

test('GET /api/motors/stats 返回聚合统计且不被当成 id', async () => {
  const list = await request(app).get('/api/motors');
  const res = await request(app).get('/api/motors/stats');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  const stats = res.body.data;
  assert.equal(stats.total, list.body.total);
  const powers = list.body.data.map((m) => m.power).filter((p) => typeof p === 'number');
  assert.equal(stats.powerMin, Math.min(...powers));
  assert.equal(stats.powerMax, Math.max(...powers));
  assert.ok(stats.frameSizes > 0);
  assert.ok(typeof stats.updatedAt === 'string');
});

test('分页参数生效且 pages 正确', async () => {
  const res = await request(app).get('/api/motors').query({ page: 1, pageSize: 2 });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 2);
  assert.equal(res.body.pageSize, 2);
  assert.equal(res.body.pages, Math.ceil(res.body.total / 2));

  const second = await request(app).get('/api/motors').query({ page: 2, pageSize: 2 });
  assert.equal(second.status, 200);
  assert.notEqual(second.body.data[0].id, res.body.data[0].id);
});

test('分页参数越界被拒绝', async () => {
  assert.equal((await request(app).get('/api/motors').query({ page: 0 })).status, 400);
  assert.equal((await request(app).get('/api/motors').query({ pageSize: 1000 })).status, 400);
  assert.equal((await request(app).get('/api/motors').query({ page: 'abc' })).status, 400);
});

test('按型号筛选', async () => {
  const res = await request(app).get('/api/motors').query({ model: 'Y160M-4' });
  assert.equal(res.status, 200);
  assert.equal(res.body.total, 1);
  assert.equal(res.body.data[0].model, 'Y160M-4');
});

test('LIKE 通配符被转义（% 不再匹配全部）', async () => {
  const res = await request(app).get('/api/motors').query({ model: '%' });
  assert.equal(res.status, 200);
  assert.equal(res.body.total, 0);
});

test('功率区间筛选', async () => {
  const res = await request(app).get('/api/motors').query({ power_min: 10, power_max: 12 });
  assert.equal(res.status, 200);
  assert.ok(res.body.total >= 1);
  res.body.data.forEach((motor) => {
    assert.ok(motor.power >= 10 && motor.power <= 12);
  });
});

test('区间 min > max 返回 400', async () => {
  const res = await request(app).get('/api/motors').query({ power_min: 100, power_max: 1 });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'VALIDATION_ERROR');
});

test('非法数字与非法排序字段返回 400', async () => {
  assert.equal((await request(app).get('/api/motors').query({ voltage: 'abc' })).status, 400);
  assert.equal((await request(app).get('/api/motors').query({ power_min: -5 })).status, 400);
  assert.equal((await request(app).get('/api/motors').query({ sortBy: 'id; DROP TABLE motors' })).status, 400);
});

test('安装方式筛选生效', async () => {
  const res = await request(app).get('/api/motors').query({ mounting: 'IM B3' });
  assert.equal(res.status, 200);
  assert.ok(res.body.total >= 2);
  res.body.data.forEach((motor) => assert.equal(motor.mounting, 'IM B3'));
});

// ==================== 详情 ====================
test('GET /api/motors/:id 正常与异常', async () => {
  const ok = await request(app).get('/api/motors/1');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.id, 1);

  assert.equal((await request(app).get('/api/motors/999999')).status, 404);
  assert.equal((await request(app).get('/api/motors/abc')).status, 400);
  assert.equal((await request(app).get('/api/motors/1.5')).status, 400);
});

// ==================== 鉴权 ====================
test('未登录不能写数据', async () => {
  const res = await request(app).post('/api/motors').send({ model: 'X', frameSize: 'X', power: 1, voltage: 380, rpm: 900 });
  assert.equal(res.status, 401);
  assert.equal(res.body.code, 'UNAUTHORIZED');
});

test('伪造签名令牌返回 403', async () => {
  const res = await request(app)
    .get('/api/auth/me')
    .set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.invalidsig');
  assert.equal(res.status, 403);
  assert.equal(res.body.code, 'TOKEN_INVALID');
});

test('登录失败与参数校验', async () => {
  const wrong = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'wrong-pass' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'INVALID_CREDENTIALS');

  const badType = await request(app).post('/api/auth/login').send({ username: { a: 1 }, password: 'x' });
  assert.equal(badType.status, 400, '非字符串用户名应返回 400 而不是 500');

  const empty = await request(app).post('/api/auth/login').send({ username: '', password: '' });
  assert.equal(empty.status, 400);
});

test('GET /api/auth/me 返回当前用户', async () => {
  const res = await auth(request(app).get('/api/auth/me'));
  assert.equal(res.status, 200);
  assert.equal(res.body.user.username, 'admin');
  assert.equal(res.body.user.role, 'admin');
  assert.equal(res.body.user.password, undefined);
});

// ==================== 写入 ====================
test('新增电机忽略请求体中的 id', async () => {
  const res = await auth(request(app).post('/api/motors')).send({
    model: 'TEST-IDA', frameSize: '90S', power: 1.5, voltage: 380, rpm: 1400, id: 9999,
  });
  assert.equal(res.status, 201);
  assert.notEqual(res.body.data.id, 9999);
  assert.equal(res.body.data.model, 'TEST-IDA');
  createdIds.push(res.body.data.id);
});

test('重复型号返回 409', async () => {
  const res = await auth(request(app).post('/api/motors')).send({
    model: 'Y160M-4', frameSize: '160M', power: 11, voltage: 380, rpm: 1460,
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'DUPLICATE_MODEL');
});

test('参数类型与长度校验', async () => {
  const bool = await auth(request(app).post('/api/motors')).send({
    model: 'TEST-BOOL', frameSize: '90S', power: true, voltage: 380, rpm: 1400,
  });
  assert.equal(bool.status, 400, '布尔值不应被当成数字');

  const long = await auth(request(app).post('/api/motors')).send({
    model: 'M'.repeat(500), frameSize: '90S', power: 1, voltage: 380, rpm: 1400,
  });
  assert.equal(long.status, 400);

  const missing = await auth(request(app).post('/api/motors')).send({ model: 'ONLY-MODEL' });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.code, 'MISSING_FIELD');

  const badUrl = await auth(request(app).post('/api/motors')).send({
    model: 'TEST-URL', frameSize: '90S', power: 1, voltage: 380, rpm: 1400, imageUrl: 'javascript:alert(1)',
  });
  assert.equal(badUrl.status, 400);
});

test('更新电机：部分字段、显式 null 清空、未知 id', async () => {
  const created = await auth(request(app).post('/api/motors')).send({
    model: 'TEST-UPD', frameSize: '90S', power: 2.2, voltage: 380, rpm: 1400, description: '初始描述',
  });
  const id = created.body.data.id;
  createdIds.push(id);

  const updated = await auth(request(app).put(`/api/motors/${id}`)).send({ power: 3, description: null });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.power, 3);
  assert.equal(updated.body.data.description, null);

  assert.equal((await auth(request(app).put(`/api/motors/${id}`)).send({})).status, 400);
  assert.equal((await auth(request(app).put('/api/motors/999999')).send({ power: 1 })).status, 404);
  assert.equal((await auth(request(app).put(`/api/motors/${id}`)).send({ power: -1 })).status, 400);
});

test('删除电机', async () => {
  const created = await auth(request(app).post('/api/motors')).send({
    model: 'TEST-DEL', frameSize: '90S', power: 1, voltage: 380, rpm: 1400,
  });
  const id = created.body.data.id;

  assert.equal((await auth(request(app).delete(`/api/motors/${id}`))).status, 200);
  assert.equal((await request(app).get(`/api/motors/${id}`)).status, 404);
  assert.equal((await auth(request(app).delete(`/api/motors/${id}`))).status, 404);
});

// ==================== 导出 ====================
test('CSV 导出带 BOM 与表头', async () => {
  const res = await request(app).get('/api/motors/export');
  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /text\/csv/);
  assert.match(res.headers['content-disposition'], /attachment/);
  assert.equal(res.text.charCodeAt(0), 0xfeff, '应以 UTF-8 BOM 开头');
  assert.match(res.text, /型号/);
  assert.match(res.text, /Y160M-4/);
});

test('CSV 导出：公式注入被中和，且排序参数生效', async () => {
  // 造一条以 = 开头的描述，模拟被 Excel 当成公式执行的风险
  const created = await auth(request(app).post('/api/motors')).send({
    model: 'CSV-INJECT-1', frameSize: '90S', power: 1.1, voltage: 380, rpm: 1400,
    description: '=HYPERLINK("http://evil.example","click")',
  });
  assert.equal(created.status, 201);

  const res = await request(app).get('/api/motors/export').query({ sortBy: 'power_desc' });
  assert.equal(res.status, 200);
  assert.ok(res.text.includes("'=HYPERLINK"), '公式开头的单元格应被加单引号前缀');

  const powers = res.text
    .split('\r\n')
    .slice(1)
    .filter(Boolean)
    .map((line) => Number(line.split(',')[2]))
    .filter((value) => Number.isFinite(value));
  assert.deepEqual(powers, [...powers].sort((a, b) => b - a), '应按 power_desc 导出');
});

test('GET /api/motors/:id/related 优先返回同机座号/相近功率，且不含自身', async () => {
  const list = await request(app).get('/api/motors').query({ pageSize: 100 });
  const target = list.body.data.find((motor) => motor.model === 'Y160M-4');
  assert.ok(target, '需要 Y160M-4 作为基准');

  const res = await request(app).get(`/api/motors/${target.id}/related`).query({ limit: 3 });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.data));
  assert.equal(res.body.data.length, 3);
  assert.ok(res.body.data.every((motor) => motor.id !== target.id));
  assert.equal(res.body.data[0].frameSize, '160M', '同机座号应排在最前');

  assert.equal((await request(app).get('/api/motors/999999/related')).status, 404);
});

const IMPORT_HEADER = '型号,机座号,额定功率(kW),额定电压(V),额定转速(rpm),效率(%),描述\r\n';
const importBody = (lines) => `${IMPORT_HEADER}${lines.join('\r\n')}\r\n`;

test('CSV 导入：dryRun 只校验不写库', async () => {
  const csv = importBody(['IMP-100L-4,100L,2.2,380,1440,86.5,测试行']);
  const res = await auth(request(app).post('/api/motors/import').query({ dryRun: 1 }))
    .set('Content-Type', 'text/csv')
    .send(csv);

  assert.equal(res.status, 200);
  assert.equal(res.body.data.dryRun, true);
  assert.equal(res.body.data.total, 1);
  assert.equal(res.body.data.valid, 1);
  assert.equal(res.body.data.imported, 0);
  assert.equal(res.body.data.errors.length, 0);

  const check = await request(app).get('/api/motors').query({ model: 'IMP-100L-4' });
  assert.equal(check.body.total, 0, 'dryRun 不应写库');
});

test('CSV 导入：写入成功并跳过重复与非法行', async () => {
  const csv = importBody([
    'IMP-112M-4,112M,4,380,1440,88.6,合法行',
    'Y160M-4,160M,11,380,1460,91.5,已存在的型号',
    ',112M,4,380,1440,88.6,缺型号',
    'IMP-BAD-POWER,112M,abc,380,1440,88.6,功率非法',
  ]);
  const res = await auth(request(app).post('/api/motors/import'))
    .set('Content-Type', 'text/csv')
    .send(csv);

  assert.equal(res.status, 200);
  assert.equal(res.body.data.imported, 1);
  assert.equal(res.body.data.skipped, 3);
  const messages = res.body.data.errors.map((item) => item.message).join(' | ');
  assert.match(messages, /型号已存在/);
  assert.match(messages, /型号/);

  const created = await request(app).get('/api/motors').query({ model: 'IMP-112M-4' });
  assert.equal(created.body.total, 1);
  assert.equal(created.body.data[0].power, 4);
});

test('CSV 导入：缺列、空内容、超行数、未授权都被拒绝', async () => {
  const missingColumn = await auth(request(app).post('/api/motors/import'))
    .set('Content-Type', 'text/csv')
    .send('型号,机座号\r\nA,90S\r\n');
  assert.equal(missingColumn.status, 400);
  assert.equal(missingColumn.body.code, 'MISSING_COLUMNS');

  const empty = await auth(request(app).post('/api/motors/import'))
    .set('Content-Type', 'text/csv')
    .send('');
  assert.equal(empty.status, 400);

  const tooMany = await auth(request(app).post('/api/motors/import'))
    .set('Content-Type', 'text/csv')
    .send(importBody(Array.from({ length: 2001 }, (_, i) => `IMP-${i},90S,1.1,380,1400,80,x`)));
  assert.equal(tooMany.status, 400);
  assert.equal(tooMany.body.code, 'TOO_MANY_ROWS');

  const anonymous = await request(app).post('/api/motors/import')
    .set('Content-Type', 'text/csv')
    .send(importBody(['ANON-1,90S,1.1,380,1400,80,x']));
  assert.equal(anonymous.status, 401);
});

// ==================== 改密与令牌吊销 ====================
test('改密：原密码错误返回 400（不是 401）', async () => {
  const res = await auth(request(app).post('/api/auth/change-password')).send({
    oldPassword: 'WrongOldPass1', newPassword: 'NewPass12345',
  });
  assert.equal(res.status, 400, '若返回 401 会被前端当成登录失效并强制退出');
  assert.equal(res.body.code, 'INVALID_OLD_PASSWORD');
});

test('改密：弱密码被拒绝', async () => {
  const res = await auth(request(app).post('/api/auth/change-password')).send({
    oldPassword: 'TestAdminPass123!', newPassword: '123456',
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'WEAK_PASSWORD');
});

test('改密成功后旧令牌立即失效，新密码可登录', async () => {
  const oldToken = token;
  const res = await auth(request(app).post('/api/auth/change-password')).send({
    oldPassword: 'TestAdminPass123!', newPassword: 'BrandNewPass123',
  });
  assert.equal(res.status, 200);

  const revoked = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldToken}`);
  assert.equal(revoked.status, 401);
  assert.equal(revoked.body.code, 'TOKEN_REVOKED');

  const relogin = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'BrandNewPass123' });
  assert.equal(relogin.status, 200);
  token = relogin.body.token;
});

// ==================== 登录失败守卫 ====================
test('连续失败会锁定，但正确密码不受影响（先失败后成功）', async () => {
  const credentials = { username: 'lockme', password: 'whatever1' };
  for (let i = 0; i < 5; i += 1) {
    const res = await request(app).post('/api/auth/login').send(credentials);
    assert.equal(res.status, 401, `第 ${i + 1} 次失败应为 401`);
  }
  const blocked = await request(app).post('/api/auth/login').send(credentials);
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.code, 'TOO_MANY_ATTEMPTS');

  // 管理员账号不受另一个 key 的失败影响
  const adminOk = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'BrandNewPass123' });
  assert.equal(adminOk.status, 200);
  loginGuard.clear();
});

// ==================== CORS ====================
test('CORS 白名单：允许来源放行，其他来源不返回 CORS 头', async () => {
  const allowed = await request(app).get('/api/motors').set('Origin', 'http://localhost:3000');
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:3000');

  const evil = await request(app).get('/api/motors').set('Origin', 'https://evil.example.com');
  assert.equal(evil.headers['access-control-allow-origin'], undefined);
});
