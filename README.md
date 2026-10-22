# Slac Monorepo — Unified Collaboration Platform

A scalable Slack-like collaboration platform engineered for web and mobile clients.

## 1. Monorepo Structure

```
├── backend/            # [COMPLETED] NestJS + TypeScript + PostgreSQL + Prisma + Socket.IO
├── web/                # [Reserved] Next.js + TypeScript web client
├── mobile/             # [Reserved] Flutter Android & iOS mobile client
├── packages/           # [Reserved] Genuine shared contracts & schemas
├── docker-compose.yml  # Local PostgreSQL and Redis container infrastructure
├── AI_RULES.md         # Persistent operating rules for AI pair programming
├── PROJECT_SPEC.md     # Feature specifications and role boundaries
├── ARCHITECTURE.md     # Backend modular monolith architecture and data flow
├── API_CONTRACT.md     # REST API specification and error codes
├── SOCKET_EVENTS.md    # Real-time Socket.IO event contract
├── IMPLEMENTATION_PLAN.md # Implementation roadmap and quality gates
└── DECISIONS.md        # Architectural Decision Records (ADRs)
```

## 2. Backend Status

The backend is fully implemented and verified:
- **REST Endpoints**: `/api/v1` (with Swagger OpenAPI at `/api/docs`)
- **Real-Time Gateway**: Socket.IO on `/realtime`
- **Database**: PostgreSQL with Prisma ORM versioned migrations
- **Unit & E2E Tests**: 100% passing automated test suite
- **Performance**: Verified via concurrent load-testing script

For backend installation, configuration, and testing instructions, see [backend/README.md](file:///Users/dreamstechnologies/StudioProjects/Flutter%20Live%20Projects/slac/backend/README.md).
