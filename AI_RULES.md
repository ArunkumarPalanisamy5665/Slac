# AI Agent Operating Rules

These durable rules apply to all AI agents and engineers working on this codebase.

## 1. Monorepo Organization & Delivery Order
- **Monorepo Directory Layout**:
  - `backend/` — NestJS + TypeScript + PostgreSQL + Prisma + Socket.IO.
  - `web/` — Next.js + TypeScript (Reserved for Web phase).
  - `mobile/` — Flutter for Android & iOS (Reserved for Mobile phase).
  - `packages/` — Reserved for strictly necessary shared resources/types.
- **Strict Phased Delivery**:
  1. **Phase 1-7: Backend First**: Complete API, data layer, Socket.IO contracts, security, migrations, tests, and documentation.
  2. **Phase 8: Web Second**: Only after backend gates pass and explicit user approval is granted.
  3. **Phase 9: Mobile Third**: Only after web phase is stable and verified.
- **Zero Frontend Scaffolding During Backend Phase**: Do not generate Next.js or Flutter code, install frontend packages, or touch `web/` or `mobile/` until backend completion is explicitly approved.

## 2. Code Quality & Truthfulness
- **Inspect Before Editing**: Always inspect current code, files, dependencies, and environment before making assumptions or modifying code.
- **No Placeholders or Fakes**: Never generate empty stub functions, mock API responses, TODO-only implementations, or unverified claims.
- **No Unverified Success Claims**: Never declare a test or feature complete without executing the relevant validation command and observing a clean pass.
- **Vertical Slice Development**: Implement changes end-to-end: Schema -> Migration -> Service -> Controller/Gateway -> Unit/Integration Tests -> Documentation.
- **Minimal Dependencies**: Do not introduce unnecessary abstractions, microservices, CQRS, or external libraries without clear, demonstrated requirements.

## 3. Security, Privacy & Error Integrity
- **Standardized Response Envelope**: Every REST response MUST strictly follow the envelope:
  - Success: `{ "success": true, "message": string, "data": T, "meta": { "requestId": string } }`
  - Error: `{ "success": false, "message": string, "error": { "code": string, "details": any }, "meta": { "requestId": string } }`
- **Centralized Exception Mapping**: Translate database errors, validation failures, and domain exceptions centrally via a global NestJS exception filter. Never leak SQL errors, credentials, internal paths, or stack traces to clients.
- **Server-Side Authorization**: Authorize every request using validated session context (workspace, channel, and conversation membership). Never trust client-supplied role claims.
- **Password & Token Security**: Use Argon2id for password hashing. Enforce short-lived access tokens and single-use, rotating refresh tokens with immediate revocation on reuse.
- **Privacy First for Location**: Location sharing must be explicit, user-initiated, and permission-checked. Never collect or broadcast background location or coordinates to a workspace by default.
