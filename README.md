# Last Words

An automated dead man's switch, cryptographic vault, and scheduled Email delivery platform. Messages and sensitive instructions are encrypted at rest (**AES-256-GCM**) and autonomously dispatched to designated recipients via **Email** when a user's inactivity threshold is exceeded.

> **Delivery Scope Note:** Production message delivery uses **Email** exclusively (Gmail REST API over HTTPS or IPv4-pinned SMTP). Legacy/development Twilio and WhatsApp adapters in the server codebase are **not** integrated for production and fail closed when `NODE_ENV=production`.

## Live App & Downloads

- **Web App:** [last-words-app-three.vercel.app](http://last-words-app-three.vercel.app/)
- **Android APK:** [Download Release APK](https://github.com/AryanSin/last-words-app/releases/download/v1.0.3/app-release.apk) · [View Releases](https://github.com/AryanSin/last-words-app/releases)

---

## Features

- **Dead Man's Switch Inactivity Detection**: Scheduled cron checks (`MESSAGE_TRIGGER_CRON`, default every 15 minutes `*/15 * * * *`) evaluate user heartbeats against per-message or account-default thresholds (1 to 3,650 days). Archived accounts are automatically excluded from both warnings and dispatches.
- **Biometric Heartbeat & Check-In**: Mobile app integrates device biometrics (Face ID, Touch ID, Fingerprint via `expo-local-authentication`) with `LifePulseButton`. When biometric lock is enabled, silent launch/foreground auto-check-ins are skipped so explicit biometric verification is required to reset the inactivity timer.
- **Radial Countdown & Email Safety Net**: Dashboard renders an SVG radial countdown (`RadialCountdown`) highlighting critical thresholds (≤ 7 days remaining), backed by a daily Email warning engine (`ADVANCE_14D`, `URGENT_7D`, `FINAL_GRACE`, and periodic heartbeat reminders).
- **Encrypted Vault Storage**: Stored message titles and bodies are encrypted at rest with **AES-256-GCM** using `scrypt`-derived keys, unique 96-bit IVs, and 128-bit authentication tags.
- **HTTPS-First Email Engine**: Dispatches MIME messages over **Gmail REST API (OAuth 2.0 on HTTPS port 443)** when `GMAIL_*` credentials are set—avoiding outbound SMTP/IPv6 egress blocks—with automatic fallback to IPv4-pinned **Nodemailer** SMTP. Production mode fails closed if no real Email credentials are configured (Ethereal test accounts are restricted to non-production).
- **Resilient Distributed Queues & TOCTOU Protection**: Built on **BullMQ** and **Redis** using distributed Redis locks (`redisLock`), deterministic job IDs (`msg-<id>`) for deduplication, check-in cancellation of queued jobs, exponential backoff retries, per-channel `DeliveryEvent` audit logs, and worker-level inactivity/archive re-verification before decrypting or sending.
- **Hardened Platform-Aware Authentication**:
  - Email & Password (`bcrypt` with constant-time comparison on unknown/passwordless accounts)
  - Strict **Google OAuth 2.0** ID token verification enforcing configured multi-client audiences (`GOOGLE_*_CLIENT_ID`) and `email_verified === true` (with unverified-account link protection on email/phone profile updates)
  - SHA-256 hashed refresh tokens in Redis with atomic single-use Lua rotation, preserved session platform lifetimes (web vs mobile), and **fail-closed** SHA-256 revoked-JWT blacklist checks on `authenticateToken`
- **Sliding-Window Rate Limiting with In-Memory Fallback**: Redis Lua sliding-window limiters across global, auth, user, message, metrics, and job routes automatically switch to a bounded in-memory sliding-window limiter if Redis is unavailable (never failing open).

---

## Monorepo Architecture

Organized as a **pnpm monorepo** (`pnpm-workspace.yaml`) with shared Zod validation schemas and TypeScript contracts:

```
last-words-app/
├── apps/
│   ├── server/                        # Node.js + Express REST API, BullMQ worker, cron scheduler
│   │   ├── prisma/                    # Prisma schema & PostgreSQL migrations
│   │   ├── tests/                     # Vitest unit & integration suites (74 tests across 13 files)
│   │   └── src/
│   │       ├── server.ts              # Standalone HTTP API entrypoint (port 3000)
│   │       ├── worker.ts              # Standalone Background Worker entrypoint (BullMQ + Crons)
│   │       ├── combined.ts            # Combined API + Worker single-process runtime entrypoint
│   │       ├── app.ts                 # Express wiring: proxy trust, CORS allowlist, rate limiters, routes
│   │       ├── config/                # Fail-closed env validation, Prisma client, TLS-verified Redis
│   │       ├── controllers/           # Auth, Users (self-ownership + sort allowlist), Messages, Metrics
│   │       ├── docs/                  # OpenAPI spec & Swagger UI (disabled in prod by default)
│   │       ├── helpers/               # Trigger threshold evaluation helpers
│   │       ├── integrations/          # Gmail REST API / IPv4 SMTP transport, strict Google OAuth
│   │       ├── jobs/                  # Trigger evaluation cron & daily Email reminder cron
│   │       ├── middleware/            # JWT fail-closed auth, X-Job-Secret operator auth, rate limiters, redacted error handler
│   │       ├── queues/                # BullMQ `message-delivery` queue & owner-scoped test Email queue
│   │       ├── routes/                # Express routers (`/auth`, `/users`, `/messages`, `/metrics`, `/jobs`)
│   │       ├── scripts/               # Local verification scripts
│   │       ├── services/              # Auth, User, Vault Message CRUD, Trigger, Reminder, Rate Limiter, OTP, Push
│   │       ├── templates/             # HTML-escaped transactional & vault Email templates
│   │       ├── utils/                 # Crypto (`AES-256-GCM`), hashed JWT/refresh utilities, Redis locks, Pino logs
│   │       └── workers/               # BullMQ delivery worker with lock, archive check & check-in TOCTOU guard
│   └── mobile/                        # Expo SDK 58 / React Native 0.88.1 / React 19.3 client
│       ├── app/                       # Expo Router screens (`(auth)/login`, `(tabs)/*`, `messages/*`)
│       ├── components/                # UI components (`LifePulseButton`, `RadialCountdown`, `VaultMessageCard`, modals)
│       ├── constants/                 # Midnight Obsidian Vault theme tokens
│       ├── hooks/                     # TanStack React Query & theme hooks
│       ├── services/                  # API client, biometric service, notification helpers, token storage
│       ├── store/                     # Zustand auth & session store (token capture before logout, biometric check-in guard)
│       ├── android/                   # Android native project (`allowBackup="false"`, release keystore enforcement)
│       ├── vercel.json                # Web deployment headers (CSP, HSTS, X-Frame-Options, Referrer-Policy)
│       └── eas.json                   # Expo Application Services build profiles
├── packages/
│   └── shared/                        # `@lastwords/shared`: Zod validation schemas & TypeScript DTO types
├── docker/
│   └── Dockerfile.server              # Non-root production TypeScript build (`USER node`, `CMD ["pnpm", "start"]`)
├── k8s/                               # Kubernetes manifests (template Secret, ConfigMap, Postgres, Redis w/ auth, API)
├── .dockerignore                      # Excludes `.git`, `node_modules`, `.env*`, logs, builds, keystores
├── DESIGN.md                          # Visual & UI/UX design specification
├── PRODUCT.md                         # Product truth, positioning, and operational constraints
└── docker-compose.yml                 # Local Postgres 15, Redis 7, API, and Worker stack
```

---

## Prerequisites

- **Node.js**: `20.x` or higher
- **pnpm**: `10.x` (managed via Corepack / workspace)
- **Docker & Docker Compose**: For running PostgreSQL 15 and Redis 7 locally

---

## Quick Start

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/AryanSin/last-words-app.git
cd last-words-app
pnpm install
```

### 2. Start Infrastructure Services

```bash
docker compose up -d postgres redis
```

> **Note**: In `docker-compose.yml`, PostgreSQL is mapped to host port **`5433`** (`5433:5432`) while internal container-to-container traffic uses `postgres:5432`.

### 3. Environment Variables Configuration

#### Backend Configuration (`apps/server/.env`):

```env
# Server
PORT=3000
NODE_ENV=development
LOG_LEVEL=debug
CORS_ORIGIN=http://localhost:8081
# Set ENABLE_SWAGGER=true only if you explicitly want /docs enabled in production

# PostgreSQL Database Connection
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/last_words?schema=public"

# Redis Connection (Rate Limiting, Hashed Refresh Tokens, Revoked JWTs, Distributed Locks, BullMQ)
# For cloud Redis TLS use rediss:// (certificate verification is strictly enforced)
REDIS_URL=""
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=""

# Security & Encryption (MUST be >= 32 chars and non-default in NODE_ENV=production)
JWT_SECRET="replace-with-strong-random-jwt-secret-min-32-chars"
MESSAGE_ENCRYPTION_SECRET="replace-with-strong-32-char-aes-secret"
JOB_SECRET="replace-with-strong-operator-secret-for-jobs-and-metrics"

# Email Service — Recommended Production Option: Gmail REST API (HTTPS OAuth 2.0)
GMAIL_CLIENT_ID=""
GMAIL_CLIENT_SECRET=""
GMAIL_REFRESH_TOKEN=""
GMAIL_USER=""

# Email Service — Alternative SMTP Option (IPv4-pinned; Ethereal fallback disallowed in production)
SMTP_HOST=""
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=""
SMTP_PASS=""
SMTP_FROM="Last Words <noreply@lastwords.app>"

# Google Sign-In Verification (at least one audience ID required for POST /auth/google)
GOOGLE_CLIENT_ID=""
GOOGLE_WEB_CLIENT_ID=""
GOOGLE_ANDROID_CLIENT_ID=""
GOOGLE_IOS_CLIENT_ID=""
```

#### Mobile App Configuration (`apps/mobile/.env`):

```env
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_GOOGLE_CLIENT_ID=""
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=""
# EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=""
# EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=""
```

> **Note for Physical Devices**: Replace `localhost` with your LAN IP or HTTPS deployment URL.

### 4. Database Setup & Migrations

```bash
cd apps/server
pnpm exec prisma db push
pnpm exec prisma generate
cd ../..
```

### 5. Running the Application

```bash
# 1. Start the HTTP API server (port 3000)
pnpm dev:server

# 2. Start the Background Worker & Cron Scheduler
pnpm dev:worker

# Or run API + Worker together in a single process:
pnpm dev:combined

# 3. Start the Expo mobile bundler
pnpm dev:mobile
```

---

## NPM Scripts Reference

From the monorepo root:

| Command | Action |
| :--- | :--- |
| `pnpm dev:server` | Start backend REST API in dev mode (`ts-node-dev src/server.ts`, port 3000) |
| `pnpm dev:worker` | Start standalone BullMQ worker & crons (`ts-node-dev src/worker.ts`) |
| `pnpm dev:combined` | Start unified API + worker + crons (`ts-node-dev src/combined.ts`) |
| `pnpm dev:mobile` | Launch Expo React Native development server |
| `pnpm typecheck` | Run TypeScript checks across `server`, `mobile`, and `shared` |
| `pnpm build` | Compile backend TypeScript (`apps/server/dist`) |
| `pnpm test` | Run backend Vitest unit & integration test suites (`vitest run`) |
| `pnpm lint` | Run ESLint across workspaces |

---

## API Overview

Interactive Swagger UI is served at `/docs` in non-production environments (or when `ENABLE_SWAGGER=true`).

### Access Boundaries & Endpoints

| Auth Scope | Method & Endpoint | Description |
| :--- | :--- | :--- |
| **Public** | `GET /`, `GET /health` | Liveness and uptime checks |
| **Auth Rate-Limited** | `POST /auth/register`, `POST /auth/login` | Account registration & constant-time password login |
| **Auth Rate-Limited** | `POST /auth/google` | Google OAuth ID token login (verified email + audience check) |
| **Auth Rate-Limited** | `POST /auth/refresh`, `POST /auth/logout` | Single-use hashed refresh rotation & JWT/refresh revocation |
| **JWT User** | `POST /auth/check-in`, `POST /users/check-in` | Reset inactivity timer & cancel pending queued delivery jobs |
| **JWT User (Self)** | `GET /users/me`, `PATCH /users/me` | Fetch/update own profile (resets verified flags on contact change) |
| **JWT User (Self)** | `GET /users/switch-status`, `POST /users/verify-password` | Switch countdown status & password re-auth (strictly auth rate-limited) |
| **JWT User (Self)** | `GET/DELETE /users/:id`, `GET /users/:id/messages`, `PATCH /users/:id/default-trigger` | Self-only user operations (`403 Forbidden` for any other `:id`) |
| **JWT User (Self)** | `POST /users/push-token`, `DELETE /users/push-token` | Manage own Expo push token |
| **JWT User (Self)** | `GET/POST /messages`, `GET /messages/me`, `GET/PATCH/DELETE /messages/:id` | Vault message CRUD scoped to `req.user.id` (`SENT` messages immutable) |
| **JWT User (Scoped)** | `POST /messages/test`, `GET /messages/test/queue`, `GET /messages/test/queue/:jobId` | Authenticated diagnostic Email test (with SMTP SSRF check & owner-scoped queue view) |
| **Operator (`X-Job-Secret`)** | `POST /jobs/trigger-message`, `POST /jobs/trigger-reminders`, `/jobs/test-*` | Operator-protected trigger & test endpoints (`X-Job-Secret` header required) |
| **Operator + JWT (`X-Job-Secret`)** | `GET /users`, `GET /users/count`, `GET /metrics/messages` | Operator user listing (allowlisted `sort` fields) and global metrics |

---

## Security & Architecture Highlights

1. **Fail-Closed Secrets, Transport & Production Fallbacks**: `NODE_ENV=production` rejects missing or default `JWT_SECRET` / `MESSAGE_ENCRYPTION_SECRET`, disables `DevWhatsAppService` fallback, and refuses Ethereal test email creation. Cloud `rediss://` connections enforce `rejectUnauthorized: true`.
2. **AES-256-GCM Vault & Hashed Redis Token State**: Message titles/contents are encrypted with AES-256-GCM at rest. Refresh tokens use SHA-256 hashes with atomic Lua consumption; revoked JWTs are hashed before Redis storage and checked fail-closed (`503` on Redis outage); `handleLogin` runs dummy `bcrypt.compare` timing equalization.
3. **TOCTOU-Resistant Switch & Worker Dispatch**: `runMessageTriggerService` and `runPushReminderService` use distributed Redis locks (`redisLock`) and deterministic BullMQ `msg-<id>` jobs. Checking in cancels pending queued jobs, and `messageDeliveryWorker` acquires a per-message lock, filters `archived: true` users, and re-verifies `shouldTriggerMessage` before decrypting and sending Email.
4. **Hardened Container & Android Builds**: `docker/Dockerfile.server` compiles production JavaScript, excludes secrets/logs via `.dockerignore`, and executes as non-root `USER node`. Android builds disable ADB/cloud backups (`android:allowBackup="false"`), block silent debug signing on release builds in `build.gradle`, skip background auto-check-in when biometrics are enabled, and capture session tokens prior to local storage wipe on logout.
