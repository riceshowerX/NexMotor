<div align="center">

**简体中文 | [English](./README.en.md)**

# ⚙️ NexMotor

**在线电机选型平台**

把厚重的电机选型手册变成可筛选、可对比、可 3D 查看的网页工具。React + Vite 前端，Express + SQLite 后端，中英双语。

![License](https://img.shields.io/github/license/riceshowerX/NexMotor?style=for-the-badge&color=1d4ed8)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite)
![Three.js](https://img.shields.io/badge/Three.js-0.160-000000?style=for-the-badge&logo=three.js)
![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-339933?style=for-the-badge&logo=node.js)

[快速开始](#-快速开始) • [功能特性](#-功能特性) • [环境变量](#-环境变量) • [API 概览](#-api-概览) • [项目结构](#-项目结构) • [常用命令](#-常用命令) • [许可证](#-许可证与版权)

</div>

---

## ✨ 功能特性

| 功能 | 说明 |
| --- | --- |
| 📊 **16 项条件筛选** | 功率/转速/电流区间、电压、机座号、效率下限、功率因数下限、噪声上限、极数、频率、防护等级、绝缘等级、安装方式、接法、型号与描述关键字。默认只展示 6 个常用项，其余收进「更多筛选」 |
| 📄 **服务端分页与排序** | 默认每页 12 条（上限 100），7 种排序；排序附带 `id` 兜底，翻页不会因同值数据抖动重复或漏项 |
| ⚖️ **参数对比** | 最多同时对比 3 台，关键参数逐行并排，功率/效率/功率因数/噪声等自动高亮更优值；选择结果存 localStorage，刷新不丢 |
| 🧊 **3D 查看器** | Three.js + react-three-fiber，支持旋转、缩放、剖面与部件高亮。**先检测 WebGL**：不支持时展示可读降级页而不是白屏 |
| 🌐 **中英双语** | i18next 驱动，语言偏好本地保存，antd 组件语言联动；`npm run check:i18n` 校验两套语言包键位一致 |
| 🛠 **后台管理** | 电机增删改查 + CSV 导出（UTF-8 BOM，Excel 打开不乱码）+ CSV 批量导入（先校验预览再写库，逐行报错），修改密码后旧令牌立即失效 |
| 🔗 **筛选可分享** | 筛选/排序/页码同步进 URL，复制链接即还原同一份筛选结果；列表页可直接导出「当前筛选 + 当前排序」的 CSV |
| 🧩 **相关型号推荐** | 详情页按「同机座号优先、功率最接近」推荐 4 个同类型号，参数不清楚时先看兄弟规格 |
| 🖨 **规格单打印** | 详情页一键打印（A4 排版、隐藏导航与按钮），浏览器"另存为 PDF"即可发给客户 |
| 📤 **对比可分享** | `/compare?ids=1,4` 打开即还原同一组对比，一键复制分享链接 |
| 🔐 **认证与限流** | JWT（HS256，显式算法白名单）+ 角色校验 + 令牌版本号吊销；登录失败按「IP + 账号」计数，成功即清零 |

## 🛠 技术栈

| 层级 | 技术方案 |
| --- | --- |
| 前端框架 | React 18 + Vite 5（JSX） |
| UI | Ant Design 5 + Tailwind CSS 3 |
| 3D | Three.js + @react-three/fiber + @react-three/drei（按需加载） |
| 路由 / 状态 | React Router 6 + Context API + 自定义 Hooks |
| 国际化 | i18next + react-i18next |
| 后端 | Node.js 20.19+ + Express 5 |
| 数据库 | SQLite（原生 SQL，全部参数化查询，WAL 模式） |
| 安全 | helmet、CORS 白名单、express-rate-limit、bcryptjs、JWT |

## 🚀 快速开始

### 环境要求

- Node.js ≥ 20.19（构建用 Vite 8，要求 20.19+ / 22.12+；推荐 22 LTS）
- npm ≥ 9

### 开发模式（前端 3000 / 后端 5000）

```bash
cd backend
npm install
cp .env.example .env          # 至少改掉 JWT_SECRET
npm run dev                   # → http://localhost:5000

# 另开终端
cd frontend
npm install
npm run dev                   # → http://localhost:3000（/api 已代理到 5000）
```

首次启动会用 `ADMIN_PASSWORD` 创建 `admin` 账号；该变量留空时，系统生成 16 位随机密码并**只在启动日志里打印一次**。

### 生产模式（单进程同源，推荐）

```bash
cd frontend && npm run build          # 产物写入 frontend/dist
cd ../backend
NODE_ENV=production SERVE_STATIC=true node src/server.js
# → 浏览器直接访问 http://<服务器>:5000，前端与 /api 同源，不需要 CORS
```

生产环境要点：

1. `JWT_SECRET` 必须 ≥ 32 位随机串，否则进程拒绝启动并打印原因。
2. 部署在 Nginx / Cloudflare 之后，务必设置 `TRUST_PROXY=1`（两层填 2），否则限流会把所有访客算成同一个 IP。
3. TLS 建议在 Nginx/CDN 终止；也可配置 `SSL_KEY_PATH` / `SSL_CERT_PATH` 让 Node 直接监听 HTTPS。
4. 忘记管理员密码：`npm run reset-password -- <新密码>`（会同时吊销旧令牌）。

### 登录后台

- 地址：`/login`，账号：`admin`
- 密码：首次启动日志中的随机密码，或你设置的 `ADMIN_PASSWORD`
- 登录后可在「修改密码」页更换；改密成功会强制重新登录（旧 JWT 立即失效）

## 🔧 环境变量

完整清单与注释见 [`backend/.env.example`](./backend/.env.example)。常用的几项：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `5000` | 监听端口 |
| `NODE_ENV` | `development` | `production` 时启用生产校验 |
| `JWT_SECRET` | 无 | **必填**，≥ 32 位；缺失或仍是示例值会拒绝启动 |
| `JWT_EXPIRES_IN` | `7d` | 令牌有效期（改密即刻吊销，不必等过期） |
| `CORS_ORIGIN` | 本地开发地址 | 逗号分隔白名单；同源部署可留空 |
| `TRUST_PROXY` | `0` | 反向代理层数，影响限流取到的客户端 IP |
| `BODY_LIMIT` | `1mb` | JSON 请求体上限，超限返回 413 |
| `API_RATE_MAX` | `600` | 每 IP / 15 分钟的接口请求上限 |
| `LOGIN_FAIL_MAX` | `8` | 同一 IP + 账号的失败次数上限（只计失败） |
| `ADMIN_PASSWORD` | 空 | 仅首次初始化使用，留空则随机生成并打印 |
| `SERVE_STATIC` | `true` | 是否由本进程托管 `frontend/dist` |
| `LOG_LEVEL` | `info` | `error` / `warn` / `info` / `debug` |

## 📡 API 概览

| 方法 | 路径 | 说明 | 鉴权 |
| --- | --- | --- | --- |
| GET | `/health` | 健康检查（含 uptime） | 否 |
| GET | `/api/motors` | 列表：筛选 + 排序 + 分页 | 否 |
| GET | `/api/motors/stats` | 聚合统计：总数、功率/转速区间、机座号数 | 否 |
| GET | `/api/motors/export` | CSV 导出（沿用筛选与 `sortBy`，≤ 5000 行，公式已中和） | 否 |
| GET | `/api/motors/:id` | 详情 | 否 |
| GET | `/api/motors/:id/related` | 相关型号（同机座号优先、功率最接近，`limit` 1–8） | 否 |
| POST | `/api/motors/import` | CSV 批量导入（`?dryRun=1` 只校验；单次 ≤ 2000 行；`text/csv` 或 JSON `{csv}`） | admin |
| POST | `/api/motors` | 新增 | admin |
| PUT | `/api/motors/:id` | 更新（字段传 `null` 表示清空） | admin |
| DELETE | `/api/motors/:id` | 删除 | admin |
| POST | `/api/auth/login` | 登录 | 否 |
| GET | `/api/auth/me` | 当前用户 | ✅ |
| POST | `/api/auth/change-password` | 修改密码（旧密码错误返回 400，不会踢登录） | ✅ |
| POST | `/api/auth/logout` | 退出（客户端清 token） | ✅ |

列表返回结构：

```json
{ "success": true, "data": [], "total": 6, "page": 1, "pageSize": 12, "pages": 1 }
```

筛选参数：

| 类型 | 参数 |
| --- | --- |
| 精确匹配 | `voltage`、`frameSize`、`poles`、`frequency`、`ip`、`insulation`、`mounting`、`connection` |
| 区间匹配 | `power_min` / `power_max`、`rpm_min` / `rpm_max`、`current_min` / `current_max`、`efficiency_min`、`powerFactor_min`、`noise_max` |
| 模糊搜索 | `model`、`description`（`%`、`_` 会被转义，不会退化成全表匹配） |
| 排序 | `sortBy`：`model_asc`、`power_asc`、`power_desc`、`rpm_asc`、`rpm_desc`、`efficiency_desc`、`noise_asc` |

错误响应统一为 `{ success: false, code, message, field? }`，`code` 可直接映射到前端 `errors.*` 文案（`VALIDATION_ERROR`、`DUPLICATE_MODEL`、`TOKEN_REVOKED`、`TOO_MANY_ATTEMPTS` 等）。

## 📁 项目结构

```
NexMotor/
├── backend/
│   ├── src/
│   │   ├── server.js            # 入口：helmet / compression / 限流 / 静态托管 / 优雅关闭
│   │   ├── config.js            # 环境变量集中读取 + 启动前校验
│   │   ├── routes/              # authRoutes / motorRoutes
│   │   ├── controllers/         # 参数校验 + 业务编排
│   │   ├── middleware/          # JWT 认证与角色、限流与登录失败守卫
│   │   ├── models/              # db（建表/迁移/种子数据）、motorModel、user
│   │   └── utils/               # validation / csv / logger
│   ├── scripts/reset-admin-password.js
│   ├── test/api.test.js         # 31 个用例（node:test + supertest）
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/               # 首页 / 目录 / 详情 / 对比 / 3D / 登录 / 后台 / 关于
│   │   ├── components/          # 布局、电机卡片与表格、筛选面板、3D 查看器
│   │   ├── api/                 # axios 封装（401 统一登出，但登录接口除外）
│   │   ├── context/             # AuthContext / CompareContext
│   │   ├── hooks/useMotors.js   # 防抖 + 分页 + 竞态取消
│   │   └── i18n/                # zh / en 语言包
│   ├── scripts/check-i18n.mjs   # 语言包键位一致性校验
│   └── vite.config.js           # 代码分割 + 开发代理
├── docs/                        # 架构说明、审查与修复记录
└── LICENSE
```

## 💻 常用命令

```bash
# ── 后端 ─────────────────────────────
cd backend
npm start              # 启动服务
npm run dev            # nodemon 热重载
npm test               # 31 个接口用例（约 1.4s）
npm run reset-password -- <新密码>

# ── 前端 ─────────────────────────────
cd frontend
npm run dev            # 开发服务器 :3000
npm run build          # 生产构建 → dist/
npm run lint           # ESLint（0 error / 0 warning 才算通过）
npm run check:i18n     # 中英语言包键位一致性
```

## 📦 构建产物

最近一次 `npm run build` 实测（Vite 5，gzip 后）：

| 资源 | 体积（gzip） | 加载时机 |
| --- | --- | --- |
| 入口 + React + antd 运行时分包（含 CSS） | ≈ 393 KB | 首屏 |
| 路由页面分包（首页/目录/详情/对比/后台等） | 各 0.5–3.2 KB | 进入对应路由 |
| 3D 查看器（含 three.js） | ≈ 219 KB | 仅 `/viewer/:id` |

3D 运行时不再进入首屏预加载列表，首页只下载必要的 React/antd 分包。

## 🤝 贡献指南

1. **报告问题**：[GitHub Issues](https://github.com/riceshowerX/NexMotor/issues)
2. **提交代码**：[Pull Requests](https://github.com/riceshowerX/NexMotor/pulls)，提交前请确认：
   - `cd backend && npm test` 全部通过
   - `cd frontend && npm run lint && npm run check:i18n` 无报错
   - `cd frontend && npm run build` 成功

## ⚠️ 免责声明

- 种子数据（6 台 Y 系列电机）与 3D 模型均为演示用途，**不代表任何真实产品的参数或外观**；上线前请替换为你自己的数据。
- 这是个人项目：功能完整可运行，但没有经过大规模并发压测，也没有做过合规审计，生产部署请自行评估。
- 按「原样」（AS IS）提供，不附带任何明示或默示担保。

## 📄 许可证与版权

[MIT License](./LICENSE)，允许自由使用、修改、分发与商用，保留版权声明与许可证文本即可。

**Copyright © 2026 riceshowerX**

文档中出现的 React、Vite、Three.js、Ant Design、Tailwind CSS、i18next、Node.js、Express、SQLite 等名称均为其各自所有者的商标或注册商标，仅用于技术描述。
