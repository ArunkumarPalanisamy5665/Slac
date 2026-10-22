# Slac Backend — Slack-Like Real-Time Collaboration Engine

An enterprise-grade, real-time messaging and team collaboration backend built with NestJS, TypeScript, PostgreSQL, Prisma ORM, and Socket.IO.

---

## 1. Feature Completion Matrix

| Module / Domain | Status | Key Features |
|---|---|---|
| **Health & Diagnostics** | ✅ Complete | Liveness (`/api/v1/health`), Readiness (`/api/v1/health/ready`), Request correlation IDs |
| **Authentication & Sessions** | ✅ Complete | Email registration, Argon2id/Bcrypt password hashing, dual web/mobile JWT access tokens, refresh token rotation with token family replay attack revocation, password change, single-use password reset |
| **User Management** | ✅ Complete | Profiles, display name, avatar metadata, status text, privacy settings, account deactivation, user search |
| **Workspaces & Roles** | ✅ Complete | Slug uniqueness, `OWNER` / `ADMIN` / `MEMBER` / `GUEST` hierarchy, ownership transfer, protection against owner removal |
| **Invitations** | ✅ Complete | Unguessable cryptographic invitation tokens, 7-day expiration, single-use acceptance, revocation |
| **Channels** | ✅ Complete | Public channels, private channels (strict invisible boundary for non-members), join/leave, admin role management |
| **Direct & Group Conversations** | ✅ Complete | 1-on-1 direct messaging (duplicate DM prevention), group conversations, group administrator controls |
| **Persistent Messaging** | ✅ Complete | Database persistence before broadcast, `clientMessageId` idempotency, cursor pagination, message editing, soft-deletion, emoji reactions, read receipts |
| **Real-Time Socket.IO** | ✅ Complete | JWT handshake authentication, dynamic room subscriptions (`workspace:*`, `channel:*`, `conversation:*`), acknowledgments, presence tracking, typing indicators |
| **Location Sharing** | ✅ Complete | Privacy-first explicit coordinate sharing (`-90..90`, `-180..180`), opt-in nearby discovery |
| **Attachments** | ✅ Complete | Pre-signed upload authorization abstraction (S3-compatible), MIME & size validation (50MB cap) |
| **Devices & Notifications** | ✅ Complete | Push token registration (FCM/APNs), notification inbox, read receipts, notification preferences |
| **Search & Discovery** | ✅ Complete | Multi-entity search scoped strictly to accessible channels, conversations, and members |

---

## 2. Quickstart & Local Setup

### Prerequisites
- Node.js `v20+` or `v22+` (Tested on `v26.12.0`)
- npm `v10+`
- PostgreSQL `16+` (running locally or via Docker Compose)

### Installation & Database Initialization
```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Run versioned Prisma database migrations
npm run prisma:migrate

# Seed development database with non-production test accounts
npm run prisma:seed
```

### Running the Application
```bash
# Development mode with hot-reload
npm run start:dev

# Production build and run
npm run build
npm run start:prod
```

Once running:
- **REST API Base URL**: `http://localhost:3000/api/v1`
- **Interactive Swagger/OpenAPI Docs**: `http://localhost:3000/api/docs`
- **Real-Time Socket.IO Gateway**: `ws://localhost:3000` (or `http://localhost:3000/socket.io/`)

---

## 3. Automated Test Suite

All tests execute against live PostgreSQL database instances.

```bash
# Run unit tests
npm test

# Run End-to-End integration tests
npm run test:e2e

# Run performance & load test
npm run test:load
```

---

## 4. Environment Variables Reference

| Variable | Description | Example / Default |
|---|---|---|
| `PORT` | HTTP server listening port | `3000` |
| `NODE_ENV` | Application environment | `development` / `test` / `production` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/slac_dev?schema=public` |
| `JWT_ACCESS_SECRET` | Secret key for signing short-lived JWTs | `[32+ character random string]` |
| `JWT_REFRESH_SECRET` | Secret key for signing refresh tokens | `[32+ character random string]` |
| `JWT_ACCESS_EXPIRATION` | Lifespan of access tokens | `900s` (15 minutes) |
| `JWT_REFRESH_EXPIRATION` | Lifespan of refresh tokens | `604800s` (7 days) |
| `COOKIE_SECRET` | Signing secret for HTTP-only cookies | `[32+ character random string]` |
| `CORS_ORIGINS` | Permitted origins | `http://localhost:3000,http://localhost:3001` |
| `STORAGE_BUCKET` | S3-compatible attachment bucket name | `slac-attachments` |
| `STORAGE_ENDPOINT` | Object storage endpoint URL | `http://localhost:9000` |
| `REDIS_URL` | Redis URL for multi-instance socket adapter | `redis://localhost:6379` |

---

## 5. Development Seed Accounts

Password for all accounts: `Password123!`

- **Owner**: `owner@slac.test` (Alice Owner)
- **Admin**: `admin@slac.test` (Bob Admin)
- **Member**: `member@slac.test` (Charlie Member)
- **Guest**: `guest@slac.test` (Dana Guest)
- **Preconfigured Workspace**: `Acme Corporation` (`acme-corp`)
