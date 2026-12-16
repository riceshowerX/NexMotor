# Changelog

本项目从 1.1.0 起按「问题 → 改动」的方式记录，详细证据见 `docs/review-2026-12-16.md`。

## [1.2.1] - 2026-12-16

依赖与工具链维护（功能不变，仅消除已披露漏洞 + 跟随上游大版本）。

### 安全

- `sqlite3` 5.1.7 → **6.0.1**：旧版传递的 `node-gyp` 链带入 21 条 `node-tar` 公告（含 2 条 critical，均为安装期 tar 解析问题）；升级并 `npm audit fix` 后后端仅剩 1 条 high（同为安装期 `tar`，需 breaking 变更才能修，已记录）。
- `react-router-dom` 6 → **7.18.7**：修掉 open redirect（`Link`/`useNavigate` 反斜杠绕过）、SSR `deserializeErrors()` 构造注入、`matchPath` 尾斜杠 ReDoS 等 2 high。
- `i18next` 23 → **27** / `react-i18next` 14 → **16**：修掉 `deepExtend` 污染内建对象的 DoS 公告。
- `vite` 5 → **8.4.4**（rolldown 内核）：修掉 dev server 任意请求读取与 `launch-editor` Windows 参数处理（high）等公告。
- `express` 4.21 → **5.3**：修掉 express 4 依赖链（`proxy-addr` critical、`body-parser`/`qs`/`ip-address`/`semver`）的公告；SPA 回退本来就用的正则路由，无需改动，36 个用例与导入/导出/鉴权实机复测全部通过。
- 前端 `npm audit`：**0 vulnerabilities**。

### 工具链

- `eslint` 8 → **9**，`.eslintrc.cjs` 迁移为扁平配置 `eslint.config.js`（react / react-hooks 6 / react-refresh 三插件保持同等规则，3D 组件单独关闭 `react/no-unknown-property`）。
- 清理 ESLint 9 下已失效的 `eslint-disable` 注释、未使用的 `catch (error)` 变量（改为可选 catch 绑定）。
- Node 版本要求提升至 **≥ 20.19**（Vite 8 要求），`frontend/package.json` 增加 `engines` 字段。

### 验证

- 后端 36/36 通过；前端 `npm run lint` 0 警告、`check:i18n` 276 键一致、`vite build` 通过（首屏 gzip ≈ 428 KB）。
- 浏览器走查：`/`、`/catalog?power_min=5&sortBy=power_desc`、`/motors/1`、`/compare?ids=1,4`、`/about`、`/viewer/1`（无 WebGL 降级）、`/admin`（跳登录）、中英切换均正常，无 console error。

## [1.2.0] - 2026-12-16

第二轮复查：先读源码找真实缺陷，再补测试锁住；随后在此基础上继续加功能。

### 修复（复查发现）

- **CSV 公式注入（安全）**：`escapeCell` 只处理引号/逗号/换行，描述里若出现 `=HYPERLINK("http://x","点我")`，导出文件在 Excel/WPS 打开会执行公式（可被用于钓鱼/DDE）。新增 `neutralizeFormula()`，对 `= + - @ \t \r` 开头的文本前置单引号，纯数字（含 `-5`）不加；`escapeCell` 先中和再转义。
- **导出忽略排序**：`GET /api/motors/export` 原先不读 `sortBy`，界面按「功率降序」看到的是这个顺序，导出却是型号升序。现按同一套 `buildOrderBy` 排序，导出内容与屏幕一致。
- **CSV 解析器**：新增 `parseCsv()`（RFC4180：引号包裹、字段内含逗号/换行、`""` 转义、去 BOM、跳过空行），导入复用它而不是 `split(',')`。
- **筛选状态被共享污染**：前端 `{ ...INITIAL_FILTERS }` 是浅拷贝，`power/rpm/current` 三个空区间对象 `{}` 被多份状态共享，任一表单原地改 `min/max` 会写进"默认值"，导致重置后仍有筛选。改为 `createInitialFilters()` 工厂深拷贝。
- **重置按钮失效**：`form.resetFields()` 回到的是 `initialValues`（即带 URL 筛选的那份），等于点了没反应。改为显式 `setFieldsValue(createInitialFilters())`。

### 新增功能

- **筛选结果可分享/可收藏**：列表页筛选、排序、页码双向同步到 URL（`?power_min=5&sortBy=power_desc&page=2`），只写非默认值保持链接干净；工具栏「复制筛选链接」一键复制。
- **导出当前筛选结果**：列表页新增按钮，把「当前筛选 + 当前排序」导成 CSV，不再只能导全量。
- **CSV 批量导入**（`POST /api/motors/import`，admin）：支持中文导出表头与英文字段名（`HEADER_ALIASES`），`?dryRun=1` 只校验不写库；必填列缺失返回 400 `MISSING_COLUMNS`，单次上限 2000 行（`TOO_MANY_ROWS`），逐行校验 + 型号查重，返回 `{total, valid, imported, skipped, preview, errors[]}`；前端先预览再确认，错误按行号列出，可下载模板。
- **相关型号推荐**（`GET /api/motors/:id/related`）：同机座号优先、功率最接近其次，排除自身，`limit` 夹在 1–8；详情页底部展示 4 个「同类可选型号」。
- **详情页打印规格表**：纯 CSS `@media print`（隐藏导航/页脚/对比条/按钮，A4 页边距、卡片不跨页断行），配合浏览器"另存为 PDF"即可给客户发规格单。
- **对比页分享链接**：`/compare?ids=1,4` 打开即还原同一组对比，清单变化实时回写地址栏，工具栏「复制分享链接」。
- **导出改 blob 下载**：原来 `window.location.href = url`，接口报错会把用户甩到 JSON 错误页；现在走 axios + `saveBlob`，失败只弹提示，文件名取自 `Content-Disposition`。

### 测试

- 后端用例 31 → **36**：公式中和 + 排序生效、相关型号排序与 404、导入 dryRun、导入跳过重复/非法行、导入缺列/空内容/超行数/未授权。
- 前端：`npm run lint` 0 error 0 warning、`check:i18n` 276 键中英一致（引用 213 处）全部有定义、`npm run build` 通过（首屏 gzip 仍为 vendor-antd 316 KB + react 52.6 KB + utils 37.5 KB + index 14.5 KB；`Viewer3D` 219.5 KB 仅 `/viewer/:id` 加载）。

## [1.1.0] - 2026-12-16

### 安全（P0）

- **令牌可吊销**：users 表新增 `tokenVersion`，JWT 载荷带 `tv`，每次请求比对；改密 / 重置密码后旧 token 立即返回 401 `TOKEN_REVOKED`。
- **登录失败守卫**：按 `ip|username` 只统计失败，默认 8 次锁一个窗口，成功即清零；`LoginFailureGuard` 取代原来「按 IP 全量计数」的登录限流（曾把管理员自己锁死 15 分钟）。
- **代理感知**：新增 `TRUST_PROXY` 配置，反代后限流取到真实客户端 IP。
- **角色校验**：写接口统一 `authenticateToken + requireRole('admin')`；JWT 显式限定 `HS256`。
- **移除仓库内后门**：删除 `backend/init.sql`（内置 admin123 哈希）与 `backend/debug-db.js`；新增 `scripts/reset-admin-password.js`（参数化 + 强度校验 + 吊销旧令牌）。
- **供应链配置**：根 `.npmrc` 移除 `verifyStoreIntegrity=false`、`strictStorePkgContentCheck=false` 等 pnpm 专属键。

### 数据安全（P0）

- **不再静默删数据**：启动时遇到重复型号只 `WARN`，不执行 `DELETE`、不建唯一索引。
- **数据库加固**：`journal_mode=WAL`、`busy_timeout=5000`、Promise 化 `run/get/all`、迁移只加列。
- **种子数据可信**：6 条演示电机取代原先含 `via.placeholder.com` 死链的数据，`imageUrl` 置空。

### 正确性（P1）

- `createMotor` 返回真实写入行（原实现请求体里的 `id` 会覆盖返回的 id）。
- 统一校验层 `utils/validation.js`：类型/整数/范围/长度、`imageUrl` 协议白名单、未知字段丢弃、显式 `null` 清空、`min > max` 与非法排序返回 400。
- 查询校验：分页 `page/pageSize`（上限 100）、LIKE 通配符转义、排序白名单（12 种）。
- 改密旧密码错误返回 400 `INVALID_OLD_PASSWORD`，前端不再把它当登录失效而踢人。

### 稳定性（P0/P2）

- **前端不再白屏**：全局 `ErrorBoundary` + 3D 查看器局部边界；`detectWebGL()` 探测失败时渲染可读降级页。
- **服务端工程化**：helmet、compression、结构化请求日志（含 `X-Request-Id`）、`/api` 全局限流、body 上限 1 MB（413）、CORS 白名单、静态托管（assets 强缓存 + SPA 回退）、API 404 JSON、统一错误处理器、优雅关闭、启动配置校验。

### 性能

- 首屏 gzip 从 **633 KB 降至 393 KB**；路由级懒加载，3D 运行时（219 KB gzip）只在 `/viewer/:id` 加载。
- 列表改为服务端分页 + 防抖 + 请求取消；首页统计改用新增的聚合接口，不再拉全表。

### 新增功能

- **参数对比**（`/compare`）：最多 3 台，参数逐行并排，自动高亮更优值，localStorage 持久化。
- **CSV 导出**：`GET /api/motors/export`，沿用筛选条件，UTF-8 BOM + CRLF，5000 行上限。
- **聚合统计接口**：`GET /api/motors/stats`；首页展示真实型号数、功率区间。
- **筛选折叠**：16 个条件默认展示 6 个，其余收进「更多筛选」，显示已启用条件数。
- **后台增强**：服务端分页表格、搜索防抖、编辑回填、字段清空、导出、删除后页码回退、改密表单。
- **本地占位图**：`public/motor-placeholder.svg`，无图/加载失败时统一降级。
- **SEO 基础**：`index.html` 补 meta/OG/noscript，新增 `robots.txt`，每页 `PageMeta` 设置标题与描述。

### 测试与文档

- 后端接口用例 **13 → 31**，覆盖鉴权、校验、分页、筛选、CRUD、导出、令牌吊销、限流、错误码（`npm test` 全通过）。
- 前端新增 `npm run lint`（ESLint 0 error/0 warning）与 `npm run check:i18n`（中英 234 键一致、174 处引用齐全）。
- 移除 5 个未使用依赖与 `@types/*`；补齐 `.eslintrc.cjs`。
- 文档：重写 `README.md` / `README.en.md` / `backend/.env.example`，新增 `docs/architecture.md`、`docs/review-2026-12-16.md`，旧文档标注为历史记录。

### 破坏性变更

- `POST /api/auth/change-password` 旧密码错误从 401 改为 **400 `INVALID_OLD_PASSWORD`**。
- `GET /api/motors` 默认分页（每页 12，最多 100）；需要全量请显式 `pageSize`，或改用导出接口。
- 会话在改密后失效，旧 token 需要重新登录。
- 环境变量新增 `TRUST_PROXY`、`BODY_LIMIT`、`API_RATE_*`、`LOGIN_FAIL_*`、`SERVE_STATIC`、`LOG_LEVEL`，详见 `.env.example`。

## [1.0.0]

- 初始版本：电机列表/筛选/详情、3D 查看器、中英双语、后台 CRUD。
