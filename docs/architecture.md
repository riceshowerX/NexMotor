# NexMotor 当前架构说明（2026-12）

本文只讲**现在是怎么实现的、为什么这么做**。历史评审文档见 `docs/architecture-review.md`（已标注为历史），问题清单与修复记录见 `docs/review-2026-12-16.md`。

## 1. 整体形态

```
浏览器 ──HTTP──> Express (:5000)
                 ├── /api/auth/*      登录、当前用户、改密
                 ├── /api/motors/*    列表、统计、详情、导出、增删改
                 ├── /health          健康检查
                 └── /*               frontend/dist（SPA 回退到 index.html）
                                    └── SQLite (motors.db, WAL)
```

默认是**单进程同源部署**：后端既提供 API 也托管前端产物，因而不涉及跨域。如果前端交给 Nginx/CDN，则关闭 `SERVE_STATIC` 并配置 `CORS_ORIGIN` 白名单。

## 2. 后端分层

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 配置 | `src/config.js` | 唯一的环境变量入口（dotenv 只在这里加载一次），并提供 `validateConfig()` 做启动前校验 |
| 入口 | `src/server.js` | 中间件装配（helmet / compression / CORS / 限流 / 请求日志 / JSON 体限制）、静态托管、错误处理、优雅关闭 |
| 路由 | `src/routes/*.js` | 路径与鉴权组合；注意 `/export`、`/stats` 必须注册在 `/:id` 之前 |
| 控制器 | `src/controllers/*.js` | 参数校验 → 调模型 → 组装响应；错误统一 `{ success:false, code, message, field? }` |
| 模型 | `src/models/*.js` | 参数化 SQL；`buildWhere` / `buildOrderBy` 在列表、计数、导出之间共用，保证三者筛选口径一致 |
| 工具 | `src/utils/*.js` | `validation`（字段与查询校验）、`csv`（BOM + 转义）、`logger`（分级日志） |

### 关键决定

- **手写 SQL 而非 ORM**：表结构简单（motors / users），手写 SQL 便于控制排序稳定性与 LIKE 转义。
- **排序必须带 id 兜底**：`ORDER BY col IS NULL, col <dir>, id ASC`，否则同功率值的数据在翻页时可能重复或漏掉。
- **LIKE 转义**：`escapeLike` 处理 `%`、`_`、`\` 并显式 `ESCAPE '\'`，避免用户输入 `%` 变成全表扫描。
- **部分更新用显式 null**：`PUT` 请求里出现 `null` 表示清空该字段，未出现的字段不动；这与「传空字符串」明确区分。
- **索引不强制唯一**：历史数据可能有重复型号，启动时只统计告警，不删数据、不建唯一索引。

## 3. 认证与限流

```
登录 → 校验用户名/密码 → 签发 JWT {userId, username, role, tv}
每个受保护请求 → 验签（HS256 白名单）→ 查 users 表比对 tokenVersion
改密 / 重置密码 → tokenVersion + 1 → 该用户所有旧 token 立即 401 TOKEN_REVOKED
```

- 角色：写接口统一 `authenticateToken + requireRole('admin')`。
- 限流分三层：`apiLimiter`（600/15min，`/health` 跳过）、`loginLimiter`（60/15min，防 bcrypt 打满）、`LoginFailureGuard`（按 `ip|username` 只计失败，成功清零）。
- `TRUST_PROXY` 决定 `req.ip` 取到的是真实客户端 IP 还是代理 IP，部署在反代后必须设置，否则限流会把所有访客算成同一个人。

## 4. 前端结构

| 关注点 | 实现 |
| --- | --- |
| 路由 | `App.jsx` 全部页面 `React.lazy`，`Suspense` 兜底；`/admin` 套 `ProtectedRoute` |
| 数据 | `hooks/useMotors.js`：300ms 防抖 + 服务端分页 + `AbortController` 取消过期请求；筛选变化时回到第 1 页 |
| 会话 | `context/AuthContext.jsx` 监听 `nexmotor:auth-expired` 事件，统一清 token；登录接口的 401 不触发登出 |
| 对比 | `context/CompareContext.jsx`：最多 3 台，存 localStorage（只存 id + model，渲染时再取详情） |
| 错误 | `api/client.js` 把后端 `code` 透出，`utils/errors.js` 映射到 `errors.*` 语言包；`ErrorBoundary` 兜底渲染异常 |
| 国际化 | `i18n/locales/{zh,en}.js` 同构键位，`scripts/check-i18n.mjs` 在 CI 里校验漂移 |
| 3D | `components/viewer3d/*` 动态导入，单独分包；先 `detectWebGL()`，不支持就走降级页 |

### 代码分割的坑（已固化在配置里）

- three.js **不单独** `manualChunks`：一旦拆出，公共 helper 会被入口静态引用，首屏就会预加载 800 KB+ 的 3D 运行时。
- `@ant-design/icons` **不能**从 antd 里拆出去：会形成 chunk 间循环依赖，运行时报 `Cannot read properties of undefined (reading 'primary')`。

## 5. 数据库

```sql
motors(id, model, frameSize, power, voltage, current, rpm, efficiency, powerFactor,
       frequency, poles, ip, insulation, mounting, connection, weight,
       lockedRotorTorque, breakdownTorque, startingCurrent, noise,
       imageUrl, description, createdAt, updatedAt)
users(id, username, password, role, tokenVersion, createdAt)
```

- 启动时 `ensureSchema()` 建表，`ensureColumns()` 只做**加列**迁移（不删列、不改类型）。
- `users` 为空时用 `ADMIN_PASSWORD`（或随机密码）创建 admin，并打一次日志。
- `motors` 为空时写入 6 条 Y 系列演示数据（`imageUrl` 为 null，前端用本地占位图）。

## 6. 错误码

| 场景 | 状态码 | code |
| --- | --- | --- |
| 字段校验失败 | 400 | `VALIDATION_ERROR` / `MISSING_FIELD` / `EMPTY_PAYLOAD` / `INVALID_ID` |
| 请求体不是合法 JSON | 400 | `INVALID_JSON` |
| 请求体过大 | 413 | `PAYLOAD_TOO_LARGE` |
| 旧密码错误 / 新旧相同 / 弱密码 | 400 | `INVALID_OLD_PASSWORD` / `SAME_PASSWORD` / `WEAK_PASSWORD` |
| 资源不存在 | 404 | `NOT_FOUND` |
| 型号重复 | 409 | `DUPLICATE_MODEL` |
| 未登录 / 令牌无效 / 过期 / 已吊销 | 401 | `UNAUTHORIZED` / `TOKEN_INVALID` / `TOKEN_EXPIRED` / `TOKEN_REVOKED` |
| 权限不足 | 403 | `FORBIDDEN` |
| 登录失败 / 限流 | 401 / 429 | `INVALID_CREDENTIALS` / `RATE_LIMITED` / `TOO_MANY_ATTEMPTS` |
| 服务端异常 | 500 | `INTERNAL_ERROR` |

前端只需按 `code` 查 `errors.*`，不依赖后端的中文文案，因此中英文界面表现一致。

## 7. 后续可以做什么

1. 数据量上来后换 PostgreSQL，并把限流换成 Redis 计数（支持多实例）。
2. 给对比页与 3D 组件补组件级测试；用 Playwright 覆盖「筛选 → 对比 → 导出」主链路。
3. 若要更好的 SEO，考虑对目录页/详情页做预渲染或 SSR。
4. 管理端可加图片上传（当前只接受 URL），以及批量导入（CSV → 表）。
