# Architectural Decision Records (ADRs)

## ADR-001: Monorepo Layout with Backend-First Delivery Order
- **Context**: The project spans backend (NestJS), web (Next.js), and mobile (Flutter) clients.
- **Decision**: Adopt a root monorepo directory containing `backend/`, `web/`, `mobile/`, and `packages/`. Enforce a strict delivery order: complete and verify backend first before initiating web or mobile development.
- **Consequences**: Avoids code drift and frontend rework by establishing authoritative, tested API and Socket contracts upfront.

## ADR-002: NestJS Modular Monolith Architecture
- **Context**: Real-time collaboration involves multiple interconnected domains (workspaces, channels, messaging, presence). Microservices add severe operational and transactional complexity at early stages.
- **Decision**: Build a modular NestJS monolith with strictly encapsulated domain modules and clear boundaries.
- **Consequences**: High development speed, unified transactional boundaries in PostgreSQL, simple local testing, and clear path to split modules later if scaling warrants.

## ADR-003: PostgreSQL with Prisma ORM
- **Context**: Relational integrity is paramount for workspace hierarchies, memberships, and message relationships.
- **Decision**: Use PostgreSQL with Prisma ORM for strongly typed data access, declarative schema modeling, and traceable migrations in version control.
- **Consequences**: Type safety between database and application layer; clear migration rollouts without raw untyped queries.

## ADR-004: Unified REST Response Envelope & Error Mapping
- **Context**: Diverse clients (Next.js, Flutter) need a predictable contract for successful responses and validation or system errors.
- **Decision**: Every HTTP response is intercepted and formatted into `{ success: boolean, message: string, data?: T, error?: { code: string, details?: any }, meta: { requestId: string } }`.
- **Consequences**: Eliminates client-side parsing ambiguity. Errors are mapped to machine-readable string codes (`VALIDATION_ERROR`, `UNAUTHORIZED`, etc.) while internal stack traces and secrets are strictly masked.

## ADR-005: Dual Token Transport with Unified Auth Domain
- **Context**: Web browsers require protection against Cross-Site Scripting (XSS), ideally using HTTP-only cookies, whereas mobile clients (Flutter) lack ambient cookie management and rely on secure native storage (Keychain/Keystore).
- **Decision**: The auth endpoints support returning refresh tokens in HTTP-only cookies for web clients or directly in the response payload for mobile clients, while sharing the same underlying JWT generation and rotation logic.
- **Consequences**: Native security best practices are met for both target platforms without duplicating authentication business logic.

## ADR-006: Argon2id Password Hashing
- **Context**: Secure password storage resistant to GPU/ASIC cracking.
- **Decision**: Use Argon2id (or modern bcrypt fallback if native bindings are constrained) with secure memory and iteration parameters.
- **Consequences**: High cryptographic resilience against brute-force attacks.

## ADR-007: Refresh Token Rotation with Token Family Reuse Detection
- **Context**: Refresh tokens must be protected against replay attacks and token theft.
- **Decision**: Store refresh tokens with a `familyId`. Issuing a new access token burns the existing refresh token and generates a new one. If an already-burned token is presented, all active tokens for that user/family are immediately revoked.
- **Consequences**: Immediate mitigation if a compromised refresh token is re-used by an adversary.

## ADR-008: Real-Time Persistence-First & Idempotency
- **Context**: Network drops or retries can cause duplicate messages or lost broadcasts.
- **Decision**: Messages sent via Socket.IO or REST must be successfully written and committed to PostgreSQL before emitting broadcasts to channel rooms. Client-generated `clientMessageId` prevents duplicate creation.
- **Consequences**: Guaranteed message durability and clean delivery acknowledgments.

## ADR-009: Explicit Opt-In Location Sharing
- **Context**: User privacy and regulatory standards around location data.
- **Decision**: Location coordinates are only captured and broadcast when explicitly shared as a location message by the user or when explicitly opting into temporary nearby discovery. Background location collection is excluded.
- **Consequences**: Strict privacy preservation, minimal liability, and transparent user control.
