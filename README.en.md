<div align="center">

**English | [简体中文](./README.md)**

# ⚙️ NexMotor

**Online Electric Motor Selection Platform**

A motor catalogue you can filter, compare and inspect in 3D — instead of a 300-page PDF. React + Vite front end, Express + SQLite back end, Chinese/English UI.

![License](https://img.shields.io/github/license/riceshowerX/NexMotor?style=for-the-badge&color=1d4ed8)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite)
![Three.js](https://img.shields.io/badge/Three.js-0.160-000000?style=for-the-badge&logo=three.js)
![Node.js](https://img.shields.io/badge/Node.js-20.19%2B-339933?style=for-the-badge&logo=node.js)

[Quick start](#-quick-start) • [Features](#-features) • [Environment variables](#-environment-variables) • [API overview](#-api-overview) • [Project structure](#-project-structure) • [Commands](#-commands) • [License](#-license--copyright)

</div>

---

## ✨ Features

| Feature | Description |
| --- | --- |
| 📊 **16 filter conditions** | Power / speed / current ranges, voltage, frame size, minimum efficiency, minimum power factor, maximum noise, poles, frequency, IP rating, insulation class, mounting type, connection, model and description keywords. Six common filters are shown by default; the rest live behind “More filters” |
| 📄 **Server-side paging and sorting** | 12 items per page by default (max 100), 7 sort orders. Sorting appends `id` as a tie-breaker so paging never duplicates or drops rows with equal values |
| ⚖️ **Side-by-side comparison** | Up to 3 motors, parameter rows aligned. Power, efficiency, power factor and noise highlight the better value. Selection is kept in localStorage |
| 🧊 **3D viewer** | Three.js + react-three-fiber with rotate, zoom, cutaway and part highlighting. **WebGL is detected first**: unsupported devices get a readable fallback page instead of a blank screen |
| 🌐 **Bilingual UI** | i18next-powered Chinese/English switching with persisted preference and antd locale sync; `npm run check:i18n` verifies both locale files share the same keys |
| 🛠 **Admin console** | Motor CRUD, CSV export (UTF-8 BOM, opens cleanly in Excel) and CSV bulk import (preview validation before writing, per-row errors). Changing the password revokes existing sessions immediately |
| 🔗 **Shareable filters** | Filters, sorting and page number sync into the URL — copy the link to reproduce the same result set; export the current filtered view as CSV |
| 🧩 **Related motors** | Detail page recommends 4 similar motors (same frame size first, then nearest power) |
| 🖨 **Printable spec sheet** | One-click A4 print layout (navigation and buttons hidden) — “Save as PDF” to send to customers |
| 📤 **Shareable comparison** | `/compare?ids=1,4` restores the same comparison; copy the link in one click |
| 🔐 **Auth and rate limiting** | JWT (HS256, explicit algorithm allow-list) + role check + token-version revocation; failed logins counted per IP + username and cleared on success |

## 🛠 Tech stack

| Layer | Technology |
| --- | --- |
| Front end | React 18 + Vite 5 (JSX) |
| UI | Ant Design 5 + Tailwind CSS 3 |
| 3D | Three.js + @react-three/fiber + @react-three/drei (lazy-loaded) |
| Routing / state | React Router 6 + Context API + custom hooks |
| i18n | i18next + react-i18next |
| Back end | Node.js 20.19+ + Express 4 |
| Database | SQLite (raw SQL, fully parameterised, WAL mode) |
| Security | helmet, CORS allow-list, express-rate-limit, bcryptjs, JWT |

## 🚀 Quick start

### Requirements

- Node.js ≥ 20.19 (Vite 8 requires 20.19+ / 22.12+; 22 LTS recommended)
- npm ≥ 9

### Development (front end :3000 / back end :5000)

```bash
cd backend
npm install
cp .env.example .env          # at minimum, change JWT_SECRET
npm run dev                   # → http://localhost:5000

# in another terminal
cd frontend
npm install
npm run dev                   # → http://localhost:3000 (/api is proxied to :5000)
```

The first start creates the `admin` account from `ADMIN_PASSWORD`. Leave it empty and a 16-character random password is generated and **printed once** in the startup log.

### Production (single origin, recommended)

```bash
cd frontend && npm run build          # output goes to frontend/dist
cd ../backend
NODE_ENV=production SERVE_STATIC=true node src/server.js
# → open http://<server>:5000 ; front end and /api share an origin, no CORS needed
```

Production checklist:

1. `JWT_SECRET` must be a random string of at least 32 characters, otherwise the process refuses to start and prints why.
2. Behind Nginx / Cloudflare, set `TRUST_PROXY=1` (2 for two hops). Otherwise all visitors share one rate-limit bucket.
3. Terminate TLS at Nginx/CDN, or set `SSL_KEY_PATH` / `SSL_CERT_PATH` to let Node serve HTTPS directly.
4. Forgot the admin password: `npm run reset-password -- <new-password>` (also revokes old tokens).

### Signing in

- `/login`, username `admin`
- Password: the one from the startup log, or your `ADMIN_PASSWORD`
- Change it in the admin console afterwards; the old JWT stops working immediately

## 🔧 Environment variables

Full list with comments: [`backend/.env.example`](./backend/.env.example).

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `5000` | Listen port |
| `NODE_ENV` | `development` | `production` enables production checks |
| `JWT_SECRET` | — | **Required**, ≥ 32 chars; missing or placeholder values block startup |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime (a password change revokes it earlier) |
| `CORS_ORIGIN` | local dev origins | Comma-separated allow-list; can stay empty for same-origin deploys |
| `TRUST_PROXY` | `0` | Number of reverse-proxy hops, used for client IP in rate limiting |
| `BODY_LIMIT` | `1mb` | JSON body limit; larger payloads get 413 |
| `API_RATE_MAX` | `600` | Requests per IP per 15 min |
| `LOGIN_FAIL_MAX` | `8` | Failed attempts per IP + username before a lockout window |
| `ADMIN_PASSWORD` | empty | Used only for first-time seeding |
| `SERVE_STATIC` | `true` | Serve `frontend/dist` from this process |
| `LOG_LEVEL` | `info` | `error` / `warn` / `info` / `debug` |

## 📡 API overview

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/health` | Health check with uptime | No |
| GET | `/api/motors` | List with filters, sorting, paging | No |
| GET | `/api/motors/stats` | Aggregate stats: count, power/speed range, frame sizes | No |
| GET | `/api/motors/export` | CSV export honouring filters and `sortBy` (≤ 5000 rows, formulas neutralized) | No |
| GET | `/api/motors/:id` | Detail | No |
| GET | `/api/motors/:id/related` | Related motors (same frame size first, nearest power; `limit` 1–8) | No |
| POST | `/api/motors/import` | CSV bulk import (`?dryRun=1` validates only; ≤ 2000 rows; `text/csv` or JSON `{csv}`) | admin |
| POST | `/api/motors` | Create | admin |
| PUT | `/api/motors/:id` | Update (`null` clears a field) | admin |
| DELETE | `/api/motors/:id` | Delete | admin |
| POST | `/api/auth/login` | Login | No |
| GET | `/api/auth/me` | Current user | ✅ |
| POST | `/api/auth/change-password` | Change password (wrong old password → 400, session kept) | ✅ |
| POST | `/api/auth/logout` | Logout (client-side token removal) | ✅ |

List response shape:

```json
{ "success": true, "data": [], "total": 6, "page": 1, "pageSize": 12, "pages": 1 }
```

Filter parameters:

| Type | Parameters |
| --- | --- |
| Exact | `voltage`, `frameSize`, `poles`, `frequency`, `ip`, `insulation`, `mounting`, `connection` |
| Range | `power_min` / `power_max`, `rpm_min` / `rpm_max`, `current_min` / `current_max`, `efficiency_min`, `powerFactor_min`, `noise_max` |
| Fuzzy | `model`, `description` (`%` and `_` are escaped, no full-table match) |
| Sorting | `sortBy`: `model_asc`, `power_asc`, `power_desc`, `rpm_asc`, `rpm_desc`, `efficiency_desc`, `noise_asc` |

Errors always look like `{ success: false, code, message, field? }`; the `code` maps directly to front-end `errors.*` strings (`VALIDATION_ERROR`, `DUPLICATE_MODEL`, `TOKEN_REVOKED`, `TOO_MANY_ATTEMPTS`, …).

## 📁 Project structure

```
NexMotor/
├── backend/
│   ├── src/
│   │   ├── server.js            # helmet / compression / rate limits / static hosting / graceful shutdown
│   │   ├── config.js            # centralised env parsing and startup validation
│   │   ├── routes/              # authRoutes / motorRoutes
│   │   ├── controllers/         # validation and request orchestration
│   │   ├── middleware/          # JWT auth + roles, rate limiters, login failure guard
│   │   ├── models/              # db (schema/migrations/seeds), motorModel, user
│   │   └── utils/               # validation / csv / logger
│   ├── scripts/reset-admin-password.js
│   ├── test/api.test.js         # 31 cases (node:test + supertest)
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── pages/               # home / catalog / detail / compare / 3D / login / admin / about
│   │   ├── components/          # layout, motor card & table, filter panel, 3D viewer
│   │   ├── api/                 # axios wrapper (401 logs out, except on /auth/login)
│   │   ├── context/             # AuthContext / CompareContext
│   │   ├── hooks/useMotors.js   # debounce + paging + request cancellation
│   │   └── i18n/                # zh / en locale files
│   ├── scripts/check-i18n.mjs   # locale key parity check
│   └── vite.config.js           # code splitting + dev proxy
├── docs/                        # architecture, review and fix records
└── LICENSE
```

## 💻 Commands

```bash
# Back end
cd backend
npm start              # start the service
npm run dev            # nodemon
npm test               # 31 API cases (~1.4s)
npm run reset-password -- <new-password>

# Front end
cd frontend
npm run dev            # dev server :3000
npm run build          # production build → dist/
npm run lint           # ESLint (passes only with 0 errors / 0 warnings)
npm run check:i18n     # locale key parity
```

## 📦 Build output

Latest measured `npm run build` (Vite 5, gzipped):

| Asset | Size (gzip) | Loaded |
| --- | --- | --- |
| Entry + React + antd vendor chunks (incl. CSS) | ≈ 393 KB | First paint |
| Route chunks (home/catalog/detail/compare/admin…) | 0.5–3.2 KB each | On navigation |
| 3D viewer (includes three.js) | ≈ 219 KB | Only on `/viewer/:id` |

The 3D runtime is no longer in the first-load preload list; the home page only downloads React and antd chunks.

## 🤝 Contributing

1. **Report issues**: [GitHub Issues](https://github.com/riceshowerX/NexMotor/issues)
2. **Send pull requests**: before submitting, make sure
   - `cd backend && npm test` passes
   - `cd frontend && npm run lint && npm run check:i18n` is clean
   - `cd frontend && npm run build` succeeds

## ⚠️ Disclaimer

- The seeded data (6 Y-series motors) and the 3D model are demo content and **do not represent any real product's specifications or appearance**. Replace them before going live.
- This is a personal project: it runs end to end, but it has not been load-tested at scale or audited for compliance. Evaluate before using it in production.
- Provided “AS IS”, without warranties of any kind.

## 📄 License & copyright

[MIT License](./LICENSE) — free to use, modify, distribute and sell, as long as the copyright notice and licence text are kept.

**Copyright © 2026 riceshowerX**

React, Vite, Three.js, Ant Design, Tailwind CSS, i18next, Node.js, Express and SQLite are trademarks or registered trademarks of their respective owners, referenced here for descriptive purposes only.
