# Project Specification: Slack-Like Collaboration Backend

## 1. Overview & Objectives
A high-performance, real-time collaboration backend built with NestJS, TypeScript, PostgreSQL, Prisma, and Socket.IO. The platform powers unified team communication across web and mobile clients with full data isolation, enterprise-grade authorization, durable messaging, and privacy-respecting location sharing.

## 2. Core Entities & Data Model
1. **User & Authentication**:
   - `User`: Identity, email, display name, avatar URL, password hash (Argon2id), active status, timestamps.
   - `RefreshToken`: Hashed token value, user reference, family identifier (for rotation replay detection), device info, expiry, revoked status.
2. **Workspaces & Memberships**:
   - `Workspace`: Unique slug, name, icon URL, owner reference, archive status.
   - `WorkspaceMembership`: User reference, Workspace reference, Role (`OWNER`, `ADMIN`, `MEMBER`, `GUEST`), joinedAt.
   - `WorkspaceInvitation`: Workspace reference, inviter reference, invitee email, cryptographically unguessable token hash, role assigned, status (`PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`), expiresAt.
3. **Channels & Channel Memberships**:
   - `Channel`: Workspace reference, name, topic, type (`PUBLIC`, `PRIVATE`), creator reference, isArchived.
   - `ChannelMembership`: Channel reference, User reference, role/permissions (`ADMIN`, `MEMBER`), joinedAt.
4. **Conversations (Direct Messages & Group DMs)**:
   - `Conversation`: Workspace reference, type (`DIRECT`, `GROUP`), creator reference.
   - `ConversationMembership`: Conversation reference, User reference, role (`ADMIN`, `MEMBER`), joinedAt.
5. **Messaging**:
   - `Message`: Conversation or Channel reference, author reference, content/text, type (`TEXT`, `LOCATION`, `SYSTEM`), clientMessageId (idempotency key), editedAt, deletedAt (soft-delete flag), replyToMessageId.
   - `MessageReaction`: Message reference, user reference, emoji code.
   - `LocationPayload`: Embedded or relational latitude, longitude, optional label, accuracy radius (explicit user sharing only).
6. **Presence & State**:
   - `Presence`: User status (`ONLINE`, `AWAY`, `OFFLINE`), lastSeenAt.
   - `ReadReceipt`: User reference, Channel/Conversation reference, lastReadMessageId, lastReadAt.
7. **Notifications & Devices**:
   - `DeviceToken`: User reference, token string, platform (`WEB`, `ANDROID`, `IOS`), lastActiveAt.
   - `Notification`: User reference, title, body, payload, readStatus, createdAt.
8. **Audit Log**:
   - `AuditLog`: Workspace reference, actor reference, action (`ROLE_CHANGE`, `MEMBER_REMOVAL`, `WORKSPACE_ARCHIVE`, `INVITE_CREATE`), target reference, metadata JSON, createdAt.

## 3. Role & Permission Hierarchy
- **Workspace Roles**:
  - `OWNER`: Full administrative power, workspace settings, role assignments, billing/deletion. Cannot be removed unless ownership is transferred.
  - `ADMIN`: Manage channels, invite/remove members, manage channel permissions. Cannot demote or remove the workspace owner.
  - `MEMBER`: Create public channels, participate in channels they belong to, initiate DMs and group DMs.
  - `GUEST`: Restricted single-channel or multi-channel access, cannot create public channels or invite others.
- **Group Conversation Roles**:
  - `ADMIN`: Add/remove participants in Group DMs, change group title.
  - `MEMBER`: Send messages, view participant list, leave group.

## 4. Multi-Platform Client Support
- **Web Client (Next.js)**:
  - Auth transport supports HTTP-only secure cookies for refresh tokens or Bearer headers.
  - Socket.IO connection authenticated via cookie/auth handshake.
- **Mobile Client (Flutter Android & iOS)**:
  - Auth transport returns tokens directly in the JSON response envelope for secure storage (Keychain / EncryptedSharedPreferences).
  - Push notification token registration via `/api/v1/devices`.
- **Shared Business Logic**: Both transports use the exact same underlying authentication services, JWT generation, validation rules, and authorization guards.

## 5. Explicit Exclusions & Safety Boundaries
- **No Background Location Tracking**: Continuous or background tracking is strictly excluded. Only point-in-time, explicitly user-submitted coordinates are shared with channel/conversation members.
- **No Unverified End-to-End Encryption (E2EE)**: Messages are encrypted in transit (TLS) and protected at rest. E2EE requires dedicated key exchange infrastructure and is not part of this MVP.
- **No Microservices Sprawl**: Built as a cohesive, modular NestJS monolith.
- **No Hard Deletes for Audited Resources**: Messages and workspaces use soft deletion to preserve audit and operational integrity.
