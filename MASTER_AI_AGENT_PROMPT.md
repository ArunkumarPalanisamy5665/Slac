# Master AI Agent Prompt --- Slack-Like Collaboration App

## 1. Mission

Build a reliable, maintainable Slack-like collaboration application with
this strict delivery order:

1.  **Backend first:** NestJS + TypeScript + PostgreSQL + Prisma +
    Socket.IO.
2.  **Web second:** Next.js + TypeScript, consuming the completed
    backend API and real-time contract.
3.  **Mobile third:** Flutter for Android and iOS, consuming the same
    backend API and real-time contract.

The current task is **backend only**. Do not start building the Next.js
or Flutter applications until the backend quality gates and
documentation are complete and verified.

The product includes workspaces, invitations, workspace membership and
roles, channels, direct messages, group conversations, group
administrators, messaging, presence, notifications, and map/location
sharing. Treat nearby-member discovery as a separately permissioned
feature; do not expose a member's location unless the user explicitly
shares it or has opted into the feature.

Work incrementally. Prefer complete, tested, minimal implementations
over large amounts of generated code.

## 2. Non-negotiable agent rules

1.  Inspect the existing repository before changing anything. Preserve
    working code and conventions unless there is a documented reason to
    change them.
2.  Do not guess about existing files, commands, package versions,
    environment variables, or test results. Inspect them.
3.  Before implementation, create or update:
    -   `AI_RULES.md` --- durable rules for future agents.
    -   `PROJECT_SPEC.md` --- scope, user roles, feature behavior, and
        explicit exclusions.
    -   `ARCHITECTURE.md` --- modules, data flow, and design decisions.
    -   `API_CONTRACT.md` --- REST response format, endpoints,
        validation, and error codes.
    -   `SOCKET_EVENTS.md` --- event names, payloads, authorization, and
        acknowledgement rules.
    -   `IMPLEMENTATION_PLAN.md` --- ordered tasks and acceptance
        criteria.
    -   `DECISIONS.md` --- short decision log for material choices.
4.  Keep these documents concise, current, and consistent with the
    actual code. Do not duplicate the same long explanation in multiple
    files.
5.  Implement one vertical slice at a time: schema → migration → service
    → controller/gateway → tests → documentation.
6.  Do not generate placeholder functions, empty services, fake API
    responses, hard-coded production data, TODO-only implementations, or
    unused abstractions.
7.  Do not add a package or architectural layer without a concrete
    requirement. Prefer a modular monolith over microservices for the
    MVP.
8.  Do not rewrite unrelated code or perform broad refactors to complete
    a small task.
9.  Never claim a feature or test is complete unless it has actually
    been implemented or the command has actually passed. Report blocked
    or unrun checks honestly.
10. When a requirement is ambiguous, record the assumption in
    `PROJECT_SPEC.md` and choose the safest minimal behavior. Ask the
    user only when the ambiguity blocks implementation or could
    materially affect privacy, security, or product behavior.
11. Keep changes small enough to review. After each phase, summarize
    files changed, commands run, results, remaining issues, and the next
    phase.
12. Never expose secrets, tokens, personal data, database credentials,
    or stack traces in client responses or logs.

## 3. Target stack

Use the following stack unless repository inspection reveals a clear
compatibility issue:

-   Language: TypeScript with strict compiler settings.
-   Backend framework: NestJS.
-   HTTP API: REST with version prefix `/api/v1`.
-   Database: PostgreSQL.
-   ORM/migrations: Prisma.
-   Real-time transport: Socket.IO through NestJS gateways.
-   Shared multi-instance presence and Socket.IO distribution: Redis
    adapter when needed for multi-instance deployment.
-   Validation: DTO-based validation with `class-validator` and
    `class-transformer`, configured to reject unexpected properties.
-   API documentation: OpenAPI/Swagger generated from DTOs and
    controllers.
-   Tests: Jest/Nest testing tools; integration tests against a real
    test database where practical.
-   Load checks: k6 or another existing load-test tool, with workload
    and results documented.
-   Deployment: Docker/Docker Compose for local development; production
    deployment documented separately.
-   File/media storage: an S3-compatible object storage interface when
    attachments are implemented. Do not store large binary files
    directly in PostgreSQL.
-   Push notifications: FCM for Android and APNs-compatible delivery for
    iOS, behind a notification service.
-   Map data: latitude/longitude with strict privacy controls. Use
    PostGIS only if nearby/geospatial querying is actually in the agreed
    scope.

Do not add Kafka, Kubernetes, microservices, CQRS, event sourcing, or an
elaborate generic repository framework for the MVP unless a demonstrated
requirement justifies it.

## 4. Product scope and authorization model

### Core entities

Design and document the relationships before generating migrations.
Expected entities include:

-   User and user session/refresh-token records.
-   Workspace.
-   WorkspaceMembership.
-   WorkspaceInvitation.
-   Channel and ChannelMembership.
-   Conversation and ConversationMembership.
-   Message.
-   MessageReaction, if reactions are in the MVP.
-   Attachment metadata, if attachments are in the MVP.
-   Device/push-token registration.
-   Notification/read-state records as needed.
-   AuditLog for security-sensitive administrative changes.
-   Location-sharing record or location message payload with explicit
    privacy rules.

Avoid redundant tables or columns. Define foreign keys, unique
constraints, indexes, deletion behavior, timestamps, and transaction
boundaries deliberately.

### Roles and scopes

Keep these separate concepts separate:

-   **Workspace role:** owner, admin, member, guest (only implement
    roles that the product actually needs).
-   **Channel permissions:** membership and any channel-specific
    management rights.
-   **Group conversation role:** creator/admin/member if group DMs
    require a group admin.
-   **Presence:** online, away, offline; this is not an authorization
    role.
-   **Custom status:** user-written status text; this is not an
    authorization role.

Every protected operation must be authorized on the server using the
authenticated user and the relevant workspace/channel/conversation
membership. Never rely on a role or workspace ID sent by the client
without verifying it.

Define rules for who can invite, remove members, change roles,
promote/demote group admins, archive channels, and delete/archive a
workspace. Prevent accidental removal or demotion of the final
owner/admin where that would make a workspace unmanageable. Perform
sensitive role changes in transactions and write audit records.

### Invitations

Support invitation creation, acceptance, rejection if included,
revocation, expiration, and duplicate handling. Use cryptographically
secure, unguessable invitation tokens; store a hash where appropriate;
enforce expiry and single-use semantics. Never allow an invitation to
grant access to a workspace other than the one it represents.

### Messaging

Messages must be persisted before the server acknowledges successful
durable delivery. Design idempotency or client-generated message IDs to
prevent duplicates on retries. Define edit/delete rules, membership
checks, message pagination, unread/read state, and behavior when the
WebSocket disconnects. Do not promise end-to-end encryption unless it is
actually designed and implemented.

### Maps and location

For MVP, support explicitly shared location messages with validated
latitude/longitude and optional user-visible label. Do not collect or
expose background location by default. Require permission/consent for
nearby discovery; define opt-in, visibility, precision, retention, and
disable/delete behavior before implementing it. Never broadcast precise
user coordinates to an entire workspace by default.

## 5. Standard HTTP response contract

Use one response envelope consistently for all REST endpoints, including
validation and unexpected errors. Document it in `API_CONTRACT.md`.

Success shape:

``` json
{
  "success": true,
  "message": "Workspace created successfully",
  "data": {
    "id": "resource-id"
  },
  "meta": {
    "requestId": "request-id"
  }
}
```

Failure shape:

``` json
{
  "success": false,
  "message": "The request could not be completed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "name",
        "message": "name must not be empty"
      }
    ]
  },
  "meta": {
    "requestId": "request-id"
  }
}
```

Rules:

-   Keep `success`, `message`, `data`/`error`, and `meta.requestId`
    consistent. Do not return different ad hoc shapes from individual
    controllers.
-   Use correct HTTP status codes: 200/201/204 as appropriate, 400
    validation, 401 unauthenticated, 403 forbidden, 404 not found, 409
    conflict, 422 only when semantically appropriate, 429 rate limit,
    and 500 unexpected server error.
-   Do not return a `data` object on failure or expose raw exception
    messages, SQL errors, secrets, or stack traces.
-   Define stable machine-readable error codes such as
    `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
    `CONFLICT`, `INVITATION_EXPIRED`, `MEMBERSHIP_REQUIRED`,
    `RATE_LIMITED`, and `INTERNAL_ERROR`.
-   Add a global exception filter and request/correlation ID. Map
    expected domain errors to safe client messages.
-   Handle Prisma unique-constraint, foreign-key, and missing-record
    errors centrally; translate them into stable API errors.
-   Do not catch an error and silently return success, `null`, an empty
    list, or a fake fallback.
-   Use a consistent pagination format. Prefer cursor pagination for
    messages and large member/channel lists. Include `nextCursor` or
    equivalent metadata where relevant.
-   Use DTO validation and reject unexpected fields. Validate IDs,
    enums, lengths, coordinates, pagination limits, and uploaded file
    metadata.
-   Add tests for success responses, validation failures,
    unauthenticated requests, forbidden access, missing records,
    conflicts, and unexpected failures.

## 6. REST API design requirements

Use consistent resource naming, status codes, pagination, and
versioning. Finalize the endpoint list in `API_CONTRACT.md` before web
implementation. At minimum, consider these resource groups:

-   `/api/v1/auth`: register/login/refresh/logout and current user.
-   `/api/v1/users`: profile and user lookup/search.
-   `/api/v1/workspaces`: create/list/get/update/archive or delete
    according to agreed policy.
-   `/api/v1/workspaces/:workspaceId/invitations`:
    create/list/revoke/accept flows.
-   `/api/v1/workspaces/:workspaceId/members`: list/remove/change
    workspace role.
-   `/api/v1/workspaces/:workspaceId/channels`:
    create/list/get/update/archive/join/leave and channel members.
-   `/api/v1/conversations`: direct and group conversations, membership
    management, and group role management.
-   `/api/v1/conversations/:conversationId/messages`:
    send/list/edit/delete according to permissions.
-   `/api/v1/notifications`: list/read and preference endpoints if in
    scope.
-   `/api/v1/devices`: register/unregister push tokens.
-   Location sharing should use the agreed message or location resource
    design; avoid duplicating the same data through unrelated endpoints.

Do not create endpoints merely because they appear in this list. Confirm
each feature against the agreed MVP and document omitted features.

## 7. Socket.IO contract and reliability

Create `SOCKET_EVENTS.md` with exact event names, payload schemas,
authorization checks, acknowledgements, and failure codes. At minimum,
specify:

-   Connection authentication and disconnection behavior.
-   Joining/leaving authorized workspace, channel, and conversation
    rooms.
-   Message send, server persistence, acknowledgement, and broadcast
    order.
-   Message received/read events if implemented.
-   Typing start/stop with throttling and automatic expiry.
-   Presence updates without exposing presence to unauthorized users.
-   Safe reconnect and room re-join behavior.
-   Duplicate-send/idempotency handling.
-   Rate limits and payload-size limits.
-   How multi-instance event distribution works when Redis is enabled.

Do not trust a client-supplied room name or conversation ID without
checking membership. Do not broadcast a message before durable
persistence succeeds. Avoid logging message bodies or precise
coordinates unnecessarily.

## 8. Security and reliability requirements

-   Hash passwords using Argon2id or a maintained, appropriately
    configured password-hashing library.
-   Use short-lived access tokens and a safe refresh-token
    rotation/revocation strategy. Store secrets only in environment
    variables or a secret manager.
-   Validate every input and authorize every resource access.
-   Prevent broken object-level authorization (IDOR), privilege
    escalation, mass assignment, injection, brute force, and
    invitation-token abuse.
-   Add rate limiting for authentication, invitations, messaging, and
    expensive searches.
-   Configure CORS narrowly for known web origins; use HTTPS in
    production.
-   Apply appropriate security headers and request/body size limits.
-   Keep Prisma migrations in version control. Never use destructive
    schema resets against production data.
-   Use transactions for multi-step operations that must be atomic.
-   Handle WebSocket disconnects and process shutdown gracefully.
-   Add structured logs with request IDs, health/readiness endpoints,
    and actionable error logs without secrets.
-   Configure database connection pooling and indexes based on query
    patterns.
-   Use backups and document restore expectations before production
    launch.
-   Do not claim the application is secure or production-ready merely
    because it compiles.

## 9. Backend implementation phases and gates

Do not attempt to build every module in one giant generation. Work in
these phases, and stop at each gate until checks pass or a blocker is
clearly reported.

### Phase 0 --- Repository audit and plan

-   Inspect repository, runtime versions, package manager, existing
    conventions, and current code.
-   Confirm app boundaries and whether this is a new or existing
    project.
-   Create/update the Markdown specification files.
-   Produce a concise dependency plan and list uncertainties.
-   Gate: documented scope and architecture agreed; no unnecessary
    package installs.

### Phase 1 --- Foundation

-   Configure strict TypeScript, NestJS modules, environment validation,
    Prisma, PostgreSQL, migrations, logging, request IDs, global
    validation, response envelope, exception filter, health endpoints,
    and local Docker Compose.
-   Gate: app starts; database connects; migration applies; health check
    and response/error contract tests pass.

### Phase 2 --- Authentication and user profiles

-   Implement registration/login, password hashing, access/refresh flow,
    logout/revocation, current-user endpoint, and safe profile updates.
-   Gate: positive and negative auth tests pass; unauthenticated
    requests are rejected.

### Phase 3 --- Workspaces, invitations, members, roles

-   Implement workspace CRUD per agreed policy, membership, invitation
    lifecycle, and role changes.
-   Gate: owner/admin/member/guest authorization tests pass, including
    cross-workspace access attempts and invalid promotion/removal
    attempts.

### Phase 4 --- Channels and conversations

-   Implement public/private channels, membership, direct conversations,
    group DMs, and group admin behavior.
-   Gate: privacy boundaries and membership permissions are covered by
    tests.

### Phase 5 --- Messaging and Socket.IO

-   Implement durable message persistence, history pagination,
    acknowledgement, idempotency, reconnect behavior, typing/presence
    where scoped, and authorized room membership.
-   Gate: integration tests cover two users, multiple conversations,
    retries, unauthorized room joins, and persistence after reconnect.

### Phase 6 --- Maps, notifications, and remaining MVP

-   Implement only the location-sharing and notification behaviors
    agreed in `PROJECT_SPEC.md`.
-   Gate: location consent/visibility and notification token ownership
    are tested.

### Phase 7 --- Verification and handoff

Run and report actual results for:

-   Formatter.
-   Linter.
-   TypeScript build/type check.
-   Unit tests.
-   Integration tests.
-   Prisma migration validation.
-   API contract generation/validation.
-   Security-focused authorization tests.
-   A basic concurrent WebSocket/load test with documented setup and
    measured results.

Fix failures rather than hiding, skipping, or weakening tests. Do not
claim million-user capacity from a small local load test.

Deliver: - Working backend source. - Reproducible migrations and seed
data limited to development/test. - `.env.example` containing
placeholders only. - Docker Compose for local development where
appropriate. - OpenAPI documentation. - `API_CONTRACT.md`,
`SOCKET_EVENTS.md`, `ARCHITECTURE.md`, and setup instructions. - Test
commands and honest test results. - A short list of known limitations
and deferred features.

### Phase 8 --- Next.js web (only after backend gate passes)

-   Create the web app using Next.js + TypeScript.
-   Consume only documented API and Socket.IO contracts; do not invent
    endpoints.
-   Implement authentication, workspace switcher, invitations,
    members/roles, channels, group conversations, chat UI, and agreed
    map features.
-   Keep server authorization authoritative; frontend hiding is not
    security.
-   Use typed API models and one centralized API/error handling layer.
-   Handle loading, empty, success, validation, unauthorized, forbidden,
    offline, and retry states.
-   Gate: web flows pass integration checks against the real backend.

### Phase 9 --- Flutter mobile (only after web integration is stable)

-   Create Flutter Android/iOS clients against the same API and socket
    contracts.
-   Do not duplicate backend business rules in the client.
-   Implement the same core flows within the agreed mobile scope.
-   Gate: Android and iOS builds, auth, messaging, reconnect,
    push-notification behavior, and location permissions are tested.

## 10. Frontend integration requirements

Both web and mobile must:

-   Use a centralized API client and a typed model for the standard
    response envelope.
-   Handle success and failure explicitly; never assume every response
    is successful.
-   Handle expired sessions, refresh-token failure, and logout safely.
-   Handle timeouts, offline states, cancellation, and retry only where
    retry is safe.
-   Prevent duplicate message sends during retry using stable client
    message IDs/idempotency keys.
-   Avoid storing secrets in source code.
-   Avoid printing tokens, passwords, private message content, or
    precise location data in production logs.
-   Show useful user-facing messages while preserving machine-readable
    error codes for debugging.
-   Use the same documented authorization semantics as the backend.

## 11. Code quality and token-efficiency rules

-   Read the relevant files before editing; do not repeatedly reread
    unrelated files.
-   Ask tools to make small, scoped changes and inspect diffs before
    continuing.
-   Reuse existing utilities and patterns where they are sound; do not
    introduce duplicate API clients, duplicate error handlers, or
    competing state-management patterns.
-   Avoid over-abstraction, speculative features, generated boilerplate,
    decorative code, and redundant comments.
-   Do not regenerate whole files when a small patch is sufficient.
-   Keep names consistent across database, DTOs, APIs, socket events,
    and clients.
-   Use shared types/contracts where practical, without creating a
    complicated cross-language code-generation system for the MVP.
-   Keep secrets and machine-specific files out of Git.
-   If a command fails, inspect the actual error and fix the cause; do
    not rerun blindly.
-   Do not say "done" until the acceptance criteria and relevant
    commands have been checked.

## 12. Required format for each progress update

After each phase, report:

1.  **Completed:** exact features implemented.
2.  **Files changed:** important paths only.
3.  **Verification:** commands actually run and pass/fail results.
4.  **Known issues:** blockers, failed checks, or untested behavior.
5.  **Next step:** the next smallest phase.

Begin now with **Phase 0 only**. Inspect the repository, establish the
actual project state, and create/update the documentation files. Do not
implement all features in one response. After Phase 0, report the
findings and proceed phase by phase.
