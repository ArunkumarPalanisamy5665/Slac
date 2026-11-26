# Complete API & Real-Time Event Inventory

This inventory documents all NestJS REST endpoints, Socket.IO gateway events, security policies, schemas, automated test statuses, and Next.js web application integration statuses for the Slack-like platform.

---

## 1. Summary Status Matrix

| Module | Total Endpoints / Events | Implemented | E2E / Unit Tested | Web Integrated | Notes & External Dependencies |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Authentication** | 8 | 8 (100%) | 8 (100%) | 5 (Core) | Real transactional password reset emails dispatched via `EmailService` |
| **Users** | 5 | 5 (100%) | 5 (100%) | 3 (Core) | Account deactivation prunes device tokens and revokes all refresh sessions |
| **Workspaces** | 9 | 9 (100%) | 9 (100%) | 4 (Core) | Transfer ownership and admin roles verified with audit trail logging |
| **Invitations** | 4 | 4 (100%) | 4 (100%) | 2 (Core) | Real transactional invitation emails dispatched with secure join links |
| **Channels** | 9 | 9 (100%) | 9 (100%) | 6 (Core) | Public browsing for workspace members & private restriction enforced |
| **Conversations** | 8 | 8 (100%) | 8 (100%) | 4 (Core) | Direct (1-on-1) and group DM threading with automatic push notification trigger |
| **Messages** | 10 | 10 (100%) | 10 (100%) | 6 (Core) | Idempotent dispatch, real-time Socket.IO broadcast, and mention notifications |
| **Locations** | 2 | 2 (100%) | 2 (100%) | 1 (Core) | Point-in-time geo sharing, map embeds, and location retention policy pruner |
| **Attachments** | 3 | 3 (100%) | 3 (100%) | Backend Ready | **Real AWS S3 & MinIO integration** (`@aws-sdk/client-s3`), presigned URLs, MIME security checks |
| **Devices** | 2 | 2 (100%) | 2 (100%) | Backend Ready | **Real FCM (Android/Web) & APNs (iOS) providers**, automatic invalid token pruning |
| **Notifications** | 4 | 4 (100%) | 4 (100%) | Backend Ready | In-app alerts (`notification:new`), DND time-window enforcement, mark-as-read |
| **Search** | 1 | 1 (100%) | 1 (100%) | Header Integrated | Workspace-scoped multi-entity search (channels, messages, members) |
| **Health** | 2 | 2 (100%) | 2 (100%) | 2 (100%) | Liveness probe and PostgreSQL readiness probe |
| **Socket.IO Gateway** | 13 | 13 (100%) | 13 (100%) | 11 (100%) | **Distributed Redis Socket.IO adapter** (`@socket.io/redis-adapter`), multi-device presence |
| **TOTAL** | **80** | **80 (100%)** | **80 (100%)** | **45 (56%)** | **Production-grade backend ready for Flutter mobile integration** |

---

## 2. Authentication (`/api/v1/auth`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /register` | Public | `{ email, password, displayName }` | `{ success, data: User }` | Yes | Integrated | Password min 8 chars, 1 digit, 1 upper |
| `POST /login` | Public | `{ email, password, isMobile? }` | `{ success, data: { user, accessToken, refreshToken } }` | Yes | Integrated | Sets secure HttpOnly cookies via Next.js BFF |
| `POST /refresh` | Public / Cookie | `{ refreshToken?, isMobile? }` | `{ success, data: { accessToken, refreshToken } }` | Yes | Integrated | Transparent retry on 401 in Next.js proxy; replay protection enabled |
| `POST /logout` | JWT Bearer | None | `{ success, data: { message } }` | Yes | Integrated | Revokes refresh session and clears cookies |
| `POST /password/change` | JWT Bearer | `{ currentPassword, newPassword }` | `{ success, data: null }` | Yes | Ready | Requires active session; revokes existing refresh tokens |
| `POST /password/reset-request`| Public | `{ email }` | `{ success, data: { resetToken? } }` | Yes | Ready | Dispatches reset email via `EmailService`; returns token in test mode |
| `POST /password/reset` | Public | `{ token, newPassword }` | `{ success, data: null }` | Yes | Ready | 1-hour expiry on token |
| `GET /me` | JWT Bearer | None | `{ success, data: UserWithWorkspaces }` | Yes | Integrated | Hydrates user session on initial load |

---

## 3. Users (`/api/v1/users`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `GET /profile` | JWT Bearer | None | `{ success, data: UserProfile }` | Yes | Integrated | Returns bio, avatar, status text |
| `PATCH /profile` | JWT Bearer | `{ displayName?, avatarUrl?, statusText? }` | `{ success, data: UserProfile }` | Yes | Ready | Sanitized input |
| `PATCH /privacy` | JWT Bearer | `{ allowDirectMessages?, allowNearbyDiscovery? }` | `{ success, data: PrivacySetting }` | Yes | Ready | Default: DMs allowed, Nearby off |
| `GET /search` | JWT Bearer | Query: `?q={name_or_email}` | `{ success, data: User[] }` | Yes | Integrated | Scoped to users in shared workspaces |
| `DELETE /account` | JWT Bearer | None | `{ success, data: { deactivated: true } }` | Yes | Ready | Soft-deactivates user, revokes refresh tokens, prunes device tokens |

---

## 4. Workspaces (`/api/v1/workspaces`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /` | JWT Bearer | `{ name, slug, iconUrl? }` | `{ success, data: Workspace }` | Yes | Integrated | Creator assigned `OWNER` role; auto-seeds `#general` |
| `GET /` | JWT Bearer | None | `{ success, data: Workspace[] }` | Yes | Integrated | Lists user's joined workspaces |
| `GET /:workspaceId` | JWT Bearer + Member | None | `{ success, data: WorkspaceWithRole }` | Yes | Integrated | Includes current user role and member count |
| `PATCH /:workspaceId` | JWT Bearer + Admin/Owner | `{ name?, iconUrl? }` | `{ success, data: Workspace }` | Yes | Ready | Restricted to `OWNER` or `ADMIN` |
| `DELETE /:workspaceId` | JWT Bearer + Owner Only | None | `{ success, data: Workspace }` | Yes | Ready | Soft-archives workspace |
| `POST /:workspaceId/transfer-ownership` | JWT Bearer + Owner Only | `{ targetUserId }` | `{ success, data: null }` | Yes | Ready | Ensures workspace never becomes ownerless |
| `GET /:workspaceId/members` | JWT Bearer + Member | Query: `?cursor=&limit=` | `{ success, data: Member[], meta: { nextCursor } }` | Yes | Integrated | Cursor-paginated |
| `PATCH /:workspaceId/members/:targetUserId/role` | JWT Bearer + Admin/Owner | `{ role: "ADMIN" \| "MEMBER" }` | `{ success, data: Member }` | Yes | Ready | Protected against demoting final owner |
| `DELETE /:workspaceId/members/:targetUserId` | JWT Bearer + Member/Admin | None | `{ success, data: { removed: true } }` | Yes | Ready | Allows admin kick or self-leave |

---

## 5. Invitations (`/api/v1`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /workspaces/:id/invitations` | JWT Bearer + Admin/Owner | `{ email, role? }` | `{ success, data: Invitation }` | Yes | Ready | 7-day expiration; dispatches email via `EmailService` |
| `GET /workspaces/:id/invitations` | JWT Bearer + Admin/Owner | None | `{ success, data: Invitation[] }` | Yes | Ready | Lists pending/expired invites |
| `DELETE /workspaces/:id/invitations/:id` | JWT Bearer + Admin/Owner | None | `{ success, data: { revoked: true } }` | Yes | Ready | Revokes pending token |
| `POST /invitations/accept` | JWT Bearer | `{ token }` | `{ success, data: WorkspaceMembership }` | Yes | Ready | Prevents duplicate joins |

---

## 6. Channels (`/api/v1`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /workspaces/:id/channels` | JWT Bearer + Member | `{ name, topic?, type: "PUBLIC" \| "PRIVATE" }` | `{ success, data: Channel }` | Yes | Integrated | Creator automatically added as `ADMIN` |
| `GET /workspaces/:id/channels` | JWT Bearer + Member | None | `{ success, data: Channel[] }` | Yes | Integrated | Returns all public + user's private channels |
| `GET /channels/:id` | JWT Bearer | None | `{ success, data: Channel }` | Yes | Integrated | Validates accessibility |
| `PATCH /channels/:id` | JWT Bearer + Channel Admin | `{ name?, topic? }` | `{ success, data: Channel }` | Yes | Ready | Restricted to channel admin |
| `POST /channels/:id/join` | JWT Bearer | None | `{ success, data: ChannelMembership }` | Yes | Integrated | Join public channels |
| `POST /channels/:id/leave` | JWT Bearer | None | `{ success, data: { left: true } }` | Yes | Integrated | Leave channel |
| `GET /channels/:id/members` | JWT Bearer | None | `{ success, data: ChannelMember[] }` | Yes | Integrated | Lists channel members |
| `POST /channels/:id/members` | JWT Bearer + Channel Admin | `{ userId, role?: "ADMIN" \| "MEMBER" }` | `{ success, data: ChannelMembership }` | Yes | Ready | Add single member to private channel |
| `POST /channels/:id/members/batch` | JWT Bearer + Channel Admin | `{ userIds: string[], role?: "ADMIN" \| "MEMBER" }` | `{ success, data: { addedCount, skippedCount, rejectedCount, addedUserIds } }` | Yes | Ready | Add multiple selected members in single operation |
| `POST /channels/:id/members/bulk-workspace` | JWT Bearer + Channel Admin | `{ role?: "ADMIN" \| "MEMBER", limit?: number }` | `{ success, data: { addedCount, skippedCount, rejectedCount, addedUserIds } }` | Yes | Ready | Bulk-add eligible workspace members (capped at limit) |
| `PATCH /channels/:id/members/:userId/role` | JWT Bearer + Channel Admin | `{ role: "ADMIN" \| "MEMBER" }` | `{ success, data: ChannelMembership }` | Yes | Ready | Promote/demote channel admin; prevents demoting last admin |
| `DELETE /channels/:id/members/:userId` | JWT Bearer + Admin/Self | None | `{ success, data: { removed: true } }` | Yes | Ready | Remove member from channel; prevents removing last admin |
| `POST /channels/:id/archive` | JWT Bearer + Channel Admin | None | `{ success, data: { archived: true, channelId } }` | Yes | Ready | Archives channel; disables ordinary posting & joining |
| `POST /channels/:id/unarchive` | JWT Bearer + Channel Admin | None | `{ success, data: { unarchived: true, channelId } }` | Yes | Ready | Re-opens archived channel for posting & joining |
| `POST /channels/:id/lock` | JWT Bearer + Channel Admin | None | `{ success, data: { locked: true, channelId, lockedAt } }` | Yes | Ready | Temporarily locks channel; blocks posting and attachments |
| `POST /channels/:id/unlock` | JWT Bearer + Channel Admin | None | `{ success, data: { unlocked: true, channelId } }` | Yes | Ready | Unlocks channel and restores posting permissions |
| `DELETE /channels/:id` | JWT Bearer + WS Owner/Admin/Creator | None | `{ success, data: { deleted: true, channelId } }` | Yes | Ready | Soft-deletes channel preserving message & audit retention |

---

## 7. Conversations (`/api/v1`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /workspaces/:id/conversations/direct` | JWT Bearer + Member | `{ recipientId }` | `{ success, data: Conversation }` | Yes | Integrated | Idempotent: returns existing thread if found |
| `POST /workspaces/:id/conversations/group` | JWT Bearer + Member | `{ name, memberIds }` | `{ success, data: Conversation }` | Yes | Ready | Creator becomes group admin |
| `GET /workspaces/:id/conversations` | JWT Bearer + Member | None | `{ success, data: Conversation[] }` | Yes | Integrated | Lists user's active DM / group DM threads |
| `GET /conversations/:id` | JWT Bearer + Participant | None | `{ success, data: Conversation }` | Yes | Integrated | Verifies user is conversation participant |
| `PATCH /conversations/:id` | JWT Bearer + Group Admin | `{ name }` | `{ success, data: Conversation }` | Yes | Ready | Updates group DM title |
| `POST /conversations/:id/members` | JWT Bearer + Group Admin | `{ memberIds }` | `{ success, data: Member[] }` | Yes | Ready | Adds participants to group DM |
| `DELETE /conversations/:id/members/:userId` | JWT Bearer + Group Admin/Self | None | `{ success, data: { removed: true } }` | Yes | Ready | Removes participant from group DM |
| `PATCH /conversations/:id/members/:userId/role`| JWT Bearer + Group Admin | `{ role: "ADMIN" \| "MEMBER" }` | `{ success, data: Member }` | Yes | Ready | Promotes/demotes group admin |

---

## 8. Messages (`/api/v1`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /channels/:id/messages` | JWT Bearer + Channel Member | `{ content, clientMessageId?, replyToId? }` | `{ success, data: Message }` | Yes | Integrated | Idempotent via `clientMessageId`; broadcasts `message:new`; parses @mentions |
| `GET /channels/:id/messages` | JWT Bearer + Member | Query: `?cursor=&limit=` | `{ success, data: Message[], meta: { nextCursor } }` | Yes | Integrated | Slack-aligned: workspace members can browse public channels |
| `POST /conversations/:id/messages` | JWT Bearer + Participant | `{ content, clientMessageId?, replyToId? }` | `{ success, data: Message }` | Yes | Integrated | Broadcasts `message:new`; dispatches push notification to participants |
| `GET /conversations/:id/messages` | JWT Bearer + Participant | Query: `?cursor=&limit=` | `{ success, data: Message[], meta: { nextCursor } }` | Yes | Integrated | Cursor-paginated |
| `PATCH /messages/:id` | JWT Bearer + Author Only | `{ content }` | `{ success, data: Message }` | Yes | Ready | Broadcasts `message:updated` |
| `DELETE /messages/:id` | JWT Bearer + Author/Admin | None | `{ success, data: { deleted: true } }` | Yes | Integrated | Soft-deletes; broadcasts `message:deleted` |
| `POST /messages/:id/reactions` | JWT Bearer | `{ emoji }` | `{ success, data: Reaction }` | Yes | Integrated | Broadcasts `message:reaction` (ADDED) |
| `DELETE /messages/:id/reactions/:emoji` | JWT Bearer | None | `{ success, data: { removed: true } }` | Yes | Ready | Broadcasts `message:reaction` (REMOVED) |
| `POST /channels/:id/read` | JWT Bearer | `{ messageId }` | `{ success, data: { marked: true } }` | Yes | Ready | Updates read receipt in database |
| `POST /conversations/:id/read` | JWT Bearer | `{ messageId }` | `{ success, data: { marked: true } }` | Yes | Ready | Updates read receipt in database |

---

## 9. Real File Storage (S3 / MinIO) (`/api/v1/attachments`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Storage Implementation Details |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /authorize-upload` | JWT Bearer | `{ fileName, fileSize, mimeType, channelId?, conversationId? }` | `{ success, data: { attachmentId, uploadUrl, fileKey, expiresInSeconds } }` | Yes | Ready | **AWS S3 / MinIO SDK (`PutObjectCommand`)**; prohibits dangerous executable MIME types & extensions (`.exe`, `.sh`); verifies channel/DM authorization |
| `POST /:attachmentId/complete` | JWT Bearer + Uploader | None | `{ success, data: Attachment }` | Yes | Ready | **Verifies file existence in storage (`HeadObjectCommand`)**; transitions status from `PENDING` to `READY` |
| `GET /:attachmentId/download-url` | JWT Bearer + Authorized | None | `{ success, data: { fileName, mimeType, fileSize, downloadUrl } }` | Yes | Ready | **AWS S3 / MinIO SDK (`GetObjectCommand`)**; enforces channel membership / workspace public access; signed URL expires in 15m |

---

## 10. Push Notifications & Devices (`/api/v1/notifications`, `/api/v1/devices`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Push Implementation Details |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /devices/token` | JWT Bearer | `{ token, platform: "ANDROID" \| "IOS" \| "WEB" }` | `{ success, data: DeviceToken }` | Yes | Ready | Upserts device token for user with active timestamp |
| `DELETE /devices/token/:token` | JWT Bearer | None | `{ success, data: { unregistered: true } }` | Yes | Ready | Unregisters push notification device |
| `GET /notifications` | JWT Bearer | Query: `?cursor=&limit=` | `{ success, data: Notification[] }` | Yes | Ready | Lists user's notifications |
| `PATCH /notifications/:id/read` | JWT Bearer | None | `{ success, data: Notification }` | Yes | Ready | Marks single notification as read |
| `PATCH /notifications/read-all` | JWT Bearer | None | `{ success, data: { readCount } }` | Yes | Ready | Marks all unread notifications as read |
| `PATCH /notifications/preferences` | JWT Bearer | `{ enablePush?, enableEmail?, dndEnabled?, dndStart?, dndEnd? }` | `{ success, data: NotificationPreference }` | Yes | Ready | Configures quiet hours & push preferences |

### Push Dispatch Architecture:
- **`FcmProvider`**: Dispatches to Android & Web devices via Firebase Cloud Messaging.
- **`ApnsProvider`**: Dispatches to iOS devices via Apple Push Notification service.
- **Automatic Pruning**: Dead tokens (e.g. `UNREGISTERED`, `BadDeviceToken`, HTTP 410) are automatically detected and pruned from `DeviceToken` table.
- **DND Guard**: Overnight and daytime quiet hours (`dndStart` / `dndEnd`) suppress push notifications while still preserving in-app notifications.

---

## 11. Distributed Socket.IO Gateway Contract (Redis Adapter)

- **Redis Adapter (`RedisIoAdapter`)**: Powered by `@socket.io/redis-adapter` and `redis`. Activated automatically when `REDIS_URL` is set; gracefully falls back to in-memory mode when running single-instance or when Redis is offline.
- **Multi-Device Presence**: When a user disconnects one tab or device, the server checks `activeSockets` in `user:<userId>` room. `OFFLINE` status is only broadcast when all user connections have closed.

### Client to Server Events
| Event Name | Auth | Payload | Server Ack Callback | Tested | Web Status |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `channel:join` | JWT Handshake | `{ channelId: string }` | `({ success: boolean, error?: string })` | Yes | Integrated |
| `channel:leave` | JWT Handshake | `{ channelId: string }` | `({ success: boolean })` | Yes | Integrated |
| `conversation:join` | JWT Handshake | `{ conversationId: string }` | `({ success: boolean, error?: string })` | Yes | Integrated |
| `conversation:leave` | JWT Handshake | `{ conversationId: string }` | `({ success: boolean })` | Yes | Integrated |
| `message:send` | JWT Handshake | `{ channelId?, conversationId?, content, clientMessageId, type? }` | `({ success: boolean, clientMessageId, message })` | Yes | Integrated |
| `typing:start` | JWT Handshake | `{ channelId?, conversationId? }` | Ephemeral broadcast | Yes | Integrated |
| `typing:stop` | JWT Handshake | `{ channelId?, conversationId? }` | Ephemeral broadcast | Yes | Integrated |

### Server to Client Events
| Event Name | Target Room | Payload | Purpose | Tested | Web Status |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `message:new` | `channel:<id>` / `conversation:<id>` | `Message` | Real-time message arrival | Yes | Integrated |
| `message:updated` | `channel:<id>` / `conversation:<id>` | `{ id, content, editedAt }` | Live message edit | Yes | Integrated |
| `message:deleted` | `channel:<id>` / `conversation:<id>` | `{ id, deletedAt }` | Live message deletion | Yes | Integrated |
| `message:reaction` | `channel:<id>` / `conversation:<id>` | `{ messageId, userId, emoji, action }` | Emoji reaction live update | Yes | Integrated |
| `user:typing` | `channel:<id>` / `conversation:<id>` | `{ userId, displayName, channelId?, conversationId? }` | Live typing indicator | Yes | Integrated |
| `presence:changed` | `workspace:<id>` | `{ userId, status, lastSeenAt }` | Multi-device peer presence | Yes | Integrated |
| `notification:new` | `user:<id>` | `Notification` | In-app real-time notification alert | Yes | Integrated |
