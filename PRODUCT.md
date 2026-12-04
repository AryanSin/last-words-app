# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

Personal contingency & estate planners: Individuals preparing critical emergency instructions, credentials, medical wishes, or personal farewell messages for loved ones in case of unforeseen incapacitation or death.

## Product Purpose

Provide an automated, cryptographically secured dead man's switch and digital message vault. Users deposit sensitive documents, credentials, or personal farewells and maintain an active heartbeat. If inactivity exceeds a configured threshold, the system autonomously decrypts and dispatches the messages to designated recipients via Email. *(Note: experimental Twilio/WhatsApp adapters in the server codebase are excluded and disabled for production use; production dispatch is exclusively Email-first.)*

## Positioning

Unlike passive password managers or static legal wills that require probate and physical discovery, Last Words acts as an active, automated dead man's switch. It combines hardware-backed biometric presence rituals, AES-256-GCM authenticated encryption at rest, fail-closed security controls, and autonomous HTTPS Email delivery without requiring third-party court orders to trigger.

## Operating Context

- Mobile-first daily/weekly check-in rituals (Face ID / Touch ID / Fingerprint pulse tap via `LifePulseButton`, bypassing silent background auto-check-ins whenever biometric lock is enabled).
- Inactivity countdown visibility (radial urgency gauge indicating days remaining).
- Secure authoring of sensitive messages with custom delivery thresholds and recipient contacts.
- High emotional stakes and trust requirements: false positives (firing early after a check-in or during duplicate trigger runs) and false negatives (silently failing delivery in production) are unacceptable.

## Capabilities and Constraints

- **Capabilities**:
  - Authenticated encrypted vault storage with **AES-256-GCM** (`scrypt`-derived master key, random 96-bit IVs, 128-bit auth tags).
  - Biometric authentication (`expo-local-authentication` for Face ID, Touch ID, Fingerprint) gating manual check-ins and security setting changes.
  - Production **Email delivery engine** over **Gmail REST API (OAuth 2.0 HTTPS port 443)** with IPv4-pinned SMTP (`Nodemailer`) fallback and HTML-escaped email templates.
  - Multi-tier **Email inactivity safety net** (14-day advance reminder, 7-day urgent warning, 24-hour grace alert, periodic heartbeat reminders) plus Expo notification helpers.
  - Multi-client authentication: Email & Password (`bcrypt` with constant-time failure handling) and Google OAuth ID token verification (strict audience matching and `email_verified` enforcement).
  - Sliding-window mobile sessions with SHA-256 hashed refresh tokens in Redis, atomic single-use rotation, and fail-closed access-token revocation checks.
  - Distributed **BullMQ** queues over TLS-verified Redis (`rediss://`) with distributed Redis locks, deterministic `msg-<id>` job deduplication, archived-account exclusion, and worker-side check-in TOCTOU validation before decrypting/delivering.
- **Constraints**:
  - Single source of truth for message delivery state, user timestamps, and `DeliveryEvent` / `JobExecution` audit logs is PostgreSQL (Prisma ORM).
  - Email is the sole production message-delivery channel (Twilio/WhatsApp providers are not integrated for production).
  - Fail-closed startup in `NODE_ENV=production`: rejects placeholder/missing `JWT_SECRET`, `MESSAGE_ENCRYPTION_SECRET`, `WHATSAPP_PROVIDER=dev`, and Ethereal test-SMTP fallback.
  - Tiered sliding-window Redis rate limiting with an automatic bounded in-memory fallback when Redis is unavailable.
  - Strict horizontal ownership (`403` on cross-user IDs) and `X-Job-Secret` operator isolation on administrative/job endpoints.

## Brand Commitments

- **Name**: Last Words (strict; never "Vault").
- **Voice**: Solemn, calm, reassuring, highly reliable, respectful of sensitive mortality/contingency subject matter.
- **Visual Foundation**: Deep Midnight Obsidian background with Radiant Cyan / Emerald Pulse accents to evoke security, life, and quiet vitality rather than morbid fear.

## Evidence on Hand

- Cross-platform client in `apps/mobile/` (**React Native 0.88.1, Expo SDK 58, React 19.3**), static web build via Vercel (`apps/mobile/vercel.json`), and hardened Android release config (`android:allowBackup="false"`, release keystore enforcement in `build.gradle`).
- Decoupled backend API, worker, and combined runtime in `apps/server/` (Express 4, BullMQ 6, `ioredis` 5, PostgreSQL 15 via Prisma 6) and shared Zod/TypeScript contracts in `packages/shared/`.
- Reusable UI components: `LifePulseButton`, `RadialCountdown`, `VaultMessageCard`, `VaultGuideModal`, `SecurityAuthModal`, `ConfirmModal`.
- Containerized multi-stage non-root build (`docker/Dockerfile.server` + `.dockerignore`) and hardened Kubernetes manifests (`k8s/`).
- Automated Vitest unit and integration suite in `apps/server/tests/` verifying crypto, schemas, email transport, rate limiting, OAuth/session isolation, and trigger/worker TOCTOU guards.

## Product Principles

1. **Never Fire in Error**: Inactivity thresholds prioritize user intent with multi-stage Email warnings, distributed trigger locks, check-in queue cancellation, and dispatch-time TOCTOU re-checks before decryption.
2. **Authentic Proof of Life**: Biometric check-in takes a single Face ID / Fingerprint tap (`LifePulseButton`), and automatic background check-ins never bypass enabled biometric locks.
3. **Fail-Closed Cryptographic & Auth Boundaries**: Secrets, TLS certificates, OAuth audience/email verification, JWT revocation, rate limiters, and production Email transport fail closed rather than degrading silently.
4. **Resilient Decoupled Delivery**: Core API operations and background dispatches are isolated across `server.ts`, `worker.ts`, and `combined.ts` entrypoints via PostgreSQL and Redis/BullMQ.

## Accessibility & Inclusion

- High contrast readable text against obsidian backgrounds.
- Explicit text labels accompanying all iconography and urgency indicators.
- Non-visual feedback (haptic vibration pulses) on check-in and confirmation actions.
