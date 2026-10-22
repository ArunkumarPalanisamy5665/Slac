# Architecture & System Design

## 1. Monorepo Organization
The repository is structured to separate concerns while enabling seamless future web and mobile integration:

```
├── backend/            # NestJS + TypeScript + PostgreSQL + Prisma + Socket.IO
├── web/                # [Reserved] Next.js + TypeScript web client
├── mobile/             # [Reserved] Flutter Android & iOS mobile client
├── packages/           # [Reserved] Genuine shared TypeScript schemas/types
├── AI_RULES.md         # Persistent operating rules for AI agents
├── PROJECT_SPEC.md     # Feature specifications and role boundaries
├── ARCHITECTURE.md     # System architecture and data flow design
├── API_CONTRACT.md     # REST API specification and error codes
├── SOCKET_EVENTS.md    # Real-time event contracts and delivery protocols
├── IMPLEMENTATION_PLAN.md # Phased implementation roadmap & acceptance gates
└── DECISIONS.md        # Architectural Decision Records (ADRs)
```

## 2. Backend Module Architecture (NestJS)

```
backend/src/
├── main.ts                     # Application bootstrap, Swagger, global pipes & filters
├── app.module.ts               # Root module orchestrating feature modules
├── common/                     # Cross-cutting concerns
│   ├── decorators/             # CurrentUser, WorkspaceRole, Public, etc.
│   ├── dto/                    # Standard API response, pagination DTOs
│   ├── filters/                # GlobalHttpExceptionFilter, PrismaExceptionFilter
│   ├── guards/                 # JwtAuthGuard, WorkspaceRoleGuard, ChannelMemberGuard
│   ├── interceptors/           # ResponseEnvelopeInterceptor, LoggingInterceptor
│   └── middleware/             # CorrelationIdMiddleware
├── database/                   # Prisma database connection service & repository helpers
│   ├── prisma.service.ts
│   └── prisma.module.ts
└── modules/
    ├── auth/                   # Registration, login, password hashing, token rotation
    ├── users/                  # User profile, search, settings
    ├── workspaces/             # Workspaces, members, roles, audit logging
    ├── invitations/            # Secure invitation creation, acceptance, validation
    ├── channels/               # Public/private channels, membership management
    ├── conversations/          # DMs, group chats, group admin controls
    ├── messages/               # Message persistence, pagination, reactions
    ├── locations/              # Explicit location messages & geospatial validation
    ├── notifications/          # Notification inbox & device push tokens
    └── realtime/               # Socket.IO Gateway, room management, event distribution
```

## 3. Data Flow & Request Lifecycle

```mermaid
sequenceDiagram
    participant Client as Web / Mobile Client
    participant Middleware as Correlation Middleware
    participant Guard as Auth & Membership Guards
    participant Controller as REST Controller / Gateway
    participant Service as Domain Service
    participant Prisma as Prisma ORM
    participant DB as PostgreSQL Database
    participant Socket as Socket.IO Gateway

    Client->>Middleware: HTTP Request / Socket Event
    Middleware->>Guard: Attach Request ID & Validate Token
    Guard->>Controller: Verified User & Workspace Context
    Controller->>Service: Call Domain Action (DTO Validated)
    Service->>Prisma: Transactional Query / Mutation
    Prisma->>DB: SQL Execution
    DB-->>Prisma: Data Result
    Prisma-->>Service: Model Entity
    Service-->>Socket: Emit Realtime Event (if broadcast needed)
    Socket-->>Client: Realtime Broadcast to Room
    Service-->>Controller: Domain Response
    Controller-->>Client: Standard JSON Envelope {success, message, data, meta}
```

## 4. Authentication & Token Transport Architecture
- **JWT Access Token**: Short lifespan (15 minutes). Signed with high-entropy secret, containing `sub` (userId) and basic claims.
- **Refresh Token Rotation**:
  - Long lifespan (7-30 days).
  - Stored as Argon2id/SHA-256 hash in database with a `familyId`.
  - When exchanged, the old token is invalidated, and a new token pair is issued in the same family.
  - Replay Attack Mitigation: If an already-used refresh token is presented, all tokens in the `familyId` are immediately revoked.
- **Dual Client Transport**:
  - **Web**: Refresh token delivered via `HttpOnly`, `Secure`, `SameSite=Lax/Strict` cookie, or Bearer token header.
  - **Mobile**: Refresh token delivered directly in the JSON response payload for encrypted mobile storage (iOS Keychain / Android EncryptedSharedPreferences).
  - Both transports execute the exact same core auth domain logic.

## 5. Real-Time Socket Architecture
- **Handshake Authentication**: Sockets must supply a valid JWT access token in `handshake.auth.token` or via cookie.
- **Room Subscriptions**:
  - Rooms are isolated: `workspace:<id>`, `channel:<id>`, `conversation:<id>`.
  - Joining a room requires on-the-fly server verification of user membership.
- **Persistence First**:
  - Inbound messages are persisted to PostgreSQL *before* any broadcast occurs.
  - Acknowledgment callback is fired back to sender with durable message metadata and `clientMessageId`.
- **Scaling**: Ready for `@socket.io/redis-adapter` for multi-instance horizontal scaling.
