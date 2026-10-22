# Implementation Plan & Quality Gates

This roadmap defines the sequential, test-driven implementation phases for the backend.

## Phase 0: Repository Audit, Monorepo Structure & Specification
- [x] Inspect environment, runtimes, package managers, and directories.
- [x] Establish monorepo structure (`backend/`, `web/`, `mobile/`, `packages/`).
- [x] Author core durable documents: `AI_RULES.md`, `PROJECT_SPEC.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `SOCKET_EVENTS.md`, `IMPLEMENTATION_PLAN.md`, `DECISIONS.md`.
- **Gate 0 Acceptance Criteria**: Passed. All specification documents exist and align with `MASTER_AI_AGENT_PROMPT.md`.

## Phase 1: Backend Foundation & Infrastructure
- [x] Initialize NestJS project in `backend/` with strict TypeScript settings.
- [x] Configure Docker Compose for PostgreSQL and Redis (`docker-compose.yml`).
- [x] Configure Prisma ORM with versioned schema and migrations applied to `slac_dev` and `slac_test`.
- [x] Implement global Request ID / Correlation ID middleware (`meta.requestId`).
- [x] Implement global standard response envelope interceptor.
- [x] Implement centralized exception filter handling HTTP, domain, and Prisma errors.
- [x] Add DTO validation pipe with `whitelist: true, forbidNonWhitelisted: true`.
- [x] Implement `/api/v1/health` and `/api/v1/health/ready` endpoints.
- **Gate 1 Acceptance Criteria**: Passed. App connects to PostgreSQL, returns standard envelopes and handles errors without leaking secrets or stack traces.

## Phase 2: Authentication & User Profiles
- [x] Implement User entity and RefreshToken entity with token family rotation.
- [x] Implement password hashing with bcrypt/argon2.
- [x] Implement registration and login with input validation.
- [x] Implement dual token transport:
  - Mobile: Access & Refresh tokens in response body.
  - Web: Refresh token in secure HTTP-only cookie, access token in body/header.
- [x] Implement refresh token rotation with immediate reuse/replay attack revocation.
- [x] Implement logout and session invalidation.
- [x] Implement `/api/v1/auth/me` and `/api/v1/users/profile` endpoints.
- [x] Implement password change and single-use password reset flows.
- **Gate 2 Acceptance Criteria**: Passed. Automated tests verify positive auth flows, token rotation, and replay attack rejection with token family revocation.

## Phase 3: Workspaces, Invitations, Members & Roles
- [x] Implement Workspace, WorkspaceMembership, and WorkspaceInvitation schemas.
- [x] Implement workspace creation (creator assigned `OWNER`, auto-creates `#general`).
- [x] Implement workspace membership listing and role management (`OWNER`, `ADMIN`, `MEMBER`, `GUEST`).
- [x] Protect against demotion or removal of the last remaining `OWNER`.
- [x] Implement secure invitation flow:
  - Unguessable invitation token generation and hashing.
  - Token expiration (7 days) and single-use validation.
  - Accept invitation and join workspace.
- [x] Implement AuditLog tracking for role changes and member removals.
- **Gate 3 Acceptance Criteria**: Passed. Owner protection, role enforcement, and invitation acceptance verified via integration tests.

## Phase 4: Channels & Conversations
- [x] Implement Channel and ChannelMembership schemas (PUBLIC and PRIVATE).
- [x] Implement channel creation, archive, join, and leave endpoints.
- [x] Implement private channel membership invitation and removal.
- [x] Implement Conversation and ConversationMembership schemas (DIRECT and GROUP).
- [x] Implement 1-on-1 direct conversation lookup/creation with duplicate prevention.
- [x] Implement group conversations with group-admin roles (add/remove members, promote/demote group admin).
- **Gate 4 Acceptance Criteria**: Passed. Private channels return 404 to non-members; duplicate direct conversations are prevented.

## Phase 5: Messaging & Socket.IO Gateway
- [x] Implement Message schema with `clientMessageId`, soft-delete, and replies.
- [x] Implement cursor-based pagination for channel and conversation messages.
- [x] Set up NestJS Socket.IO gateway with JWT handshake authentication.
- [x] Implement authorized room subscriptions (`workspace:*`, `channel:*`, `conversation:*`).
- [x] Implement durable message persistence before broadcast.
- [x] Implement `clientMessageId` idempotency to prevent duplicate messages.
- [x] Implement ephemeral events: typing indicators and presence sync.
- **Gate 5 Acceptance Criteria**: Passed. Socket connections authenticate via JWT, join authorized rooms, persist messages to database before broadcast, and handle acknowledgments.

## Phase 6: Locations, Notifications, Attachments & Search
- [x] Implement explicit location message payload validation (latitude, longitude, label).
- [x] Implement opt-in nearby discovery query with radius filtering.
- [x] Implement DeviceToken registration endpoint for mobile push notifications (FCM/APNs).
- [x] Implement internal Notification service and inbox endpoints.
- [x] Implement pre-signed attachment upload authorization (S3-compatible) with MIME and size limits.
- [x] Implement multi-entity search strictly scoped to accessible channels and workspaces.
- **Gate 6 Acceptance Criteria**: Passed. Invalid coordinates rejected; location privacy preserved; notifications and attachments verified.

## Phase 7: Verification, Hardening & Audit
- [x] Configure Swagger / OpenAPI at `/api/docs`.
- [x] Run linter and code formatter.
- [x] Run TypeScript compilation (`tsc --noEmit`).
- [x] Run comprehensive unit and integration test suites.
- [x] Run concurrent load test and record latency/throughput.
- [x] Author README setup instructions and report final results to user.
- **Gate 7 Acceptance Criteria**: Passed. 10/10 Unit tests passed, 23/23 E2E tests passed, 200/200 load requests succeeded with 3,448 req/sec throughput.
