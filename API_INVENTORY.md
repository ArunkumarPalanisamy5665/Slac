# Complete API & Real-Time Event Inventory

This inventory documents all NestJS REST endpoints, Socket.IO gateway events, security policies, schemas, automated test statuses, and Next.js web application integration statuses for the Slack-like platform.

---

## 1. Summary Status Matrix

| Module | Total Endpoints / Events | Implemented | E2E / Unit Tested | Web Integrated | Notes & External Dependencies |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Authentication** | 8 | 8 (100%) | 8 (100%) | 5 (Core) | Password reset email simulated in dev mode |
| **Users** | 5 | 5 (100%) | 5 (100%) | 3 (Core) | Privacy and deactivation ready for settings tab |
| **Workspaces** | 9 | 9 (100%) | 9 (100%) | 4 (Core) | Transfer ownership and admin roles verified |
| **Invitations** | 4 | 4 (100%) | 4 (100%) | 2 (Core) | Token invitation acceptance verified |
| **Channels** | 9 | 9 (100%) | 9 (100%) | 6 (Core) | Public browsing & private restriction enforced |
| **Conversations** | 8 | 8 (100%) | 8 (100%) | 4 (Core) | Direct (1-on-1) and group DM threading verified |
| **Messages** | 10 | 10 (100%) | 10 (100%) | 6 (Core) | Idempotent dispatch & WebSocket broadcast |
| **Locations** | 2 | 2 (100%) | 2 (100%) | 1 (Core) | HTML5 browser geolocation + Google Maps embed |
| **Attachments** | 3 | 3 (100%) | 3 (100%) | Backend Ready | Pre-signed upload authorization architecture |
| **Devices** | 2 | 2 (100%) | 2 (100%) | Backend Ready | FCM / APNs push token registration (Mobile) |
| **Notifications** | 4 | 4 (100%) | 4 (100%) | Backend Ready | Unread counters and read status updates |
| **Search** | 1 | 1 (100%) | 1 (100%) | Header Integrated | ILIKE / Full-text search across channels/DMs |
| **Health** | 2 | 2 (100%) | 2 (100%) | 2 (100%) | Liveness and PostgreSQL readiness probes |
| **Socket.IO Gateway** | 13 | 13 (100%) | 13 (100%) | 11 (100%) | Room partitions, typing, presence, messages |
| **TOTAL** | **80** | **80 (100%)** | **80 (100%)** | **45 (56%)** | **Phase 1 Web Shell complete; Mobile next** |

---

## 2. Authentication (`/api/v1/auth`)

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /register` | Public | `{ email, password, displayName }` | `{ success, data: User }` | Yes | Integrated | Password min 8 chars, 1 digit, 1 upper |
| `POST /login` | Public | `{ email, password, isMobile? }` | `{ success, data: { user, accessToken, refreshToken } }` | Yes | Integrated | Sets secure HttpOnly cookies via Next.js BFF |
| `POST /refresh` | Public / Cookie | `{ refreshToken?, isMobile? }` | `{ success, data: { accessToken, refreshToken } }` | Yes | Integrated | Transparent retry on 401 in Next.js proxy; replay protection enabled |
| `POST /logout` | JWT Bearer | None | `{ success, data: { message } }` | Yes | Integrated | Revokes refresh session and clears cookies |
| `POST /password/change` | JWT Bearer | `{ currentPassword, newPassword }` | `{ success, data: null }` | Yes | Ready | Requires active session |
| `POST /password/reset-request`| Public | `{ email }` | `{ success, data: { resetToken? } }` | Yes | Ready | Token returned in dev/test; sends email in prod |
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
| `DELETE /account` | JWT Bearer | None | `{ success, data: { deactivated: true } }` | Yes | Ready | Soft-deactivates user |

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
| `POST /workspaces/:id/invitations` | JWT Bearer + Admin/Owner | `{ email, role? }` | `{ success, data: Invitation }` | Yes | Ready | 7-day expiration |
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
| `POST /channels/:id/members` | JWT Bearer + Channel Member | `{ userId }` | `{ success, data: ChannelMembership }` | Yes | Ready | Add member to private channel |
| `DELETE /channels/:id/members/:userId` | JWT Bearer + Admin/Self | None | `{ success, data: { removed: true } }` | Yes | Ready | Remove member from channel |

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
| `POST /channels/:id/messages` | JWT Bearer + Channel Member | `{ content, clientMessageId?, replyToId? }` | `{ success, data: Message }` | Yes | Integrated | Idempotent via `clientMessageId`; broadcasts `message:new` |
| `GET /channels/:id/messages` | JWT Bearer + Member | Query: `?cursor=&limit=` | `{ success, data: Message[], meta: { nextCursor } }` | Yes | Integrated | Slack-aligned: workspace members can browse public channels |
| `POST /conversations/:id/messages` | JWT Bearer + Participant | `{ content, clientMessageId?, replyToId? }` | `{ success, data: Message }` | Yes | Integrated | Broadcasts `message:new` over Socket.IO |
| `GET /conversations/:id/messages` | JWT Bearer + Participant | Query: `?cursor=&limit=` | `{ success, data: Message[], meta: { nextCursor } }` | Yes | Integrated | Cursor-paginated |
| `PATCH /messages/:id` | JWT Bearer + Author Only | `{ content }` | `{ success, data: Message }` | Yes | Ready | Broadcasts `message:updated` |
| `DELETE /messages/:id` | JWT Bearer + Author/Admin | None | `{ success, data: { deleted: true } }` | Yes | Integrated | Soft-deletes; broadcasts `message:deleted` |
| `POST /messages/:id/reactions` | JWT Bearer | `{ emoji }` | `{ success, data: Reaction }` | Yes | Integrated | Broadcasts `message:reaction` (ADDED) |
| `DELETE /messages/:id/reactions/:emoji` | JWT Bearer | None | `{ success, data: { removed: true } }` | Yes | Ready | Broadcasts `message:reaction` (REMOVED) |
| `POST /channels/:id/read` | JWT Bearer | `{ messageId }` | `{ success, data: { marked: true } }` | Yes | Ready | Updates read receipt in database |
| `POST /conversations/:id/read` | JWT Bearer | `{ messageId }` | `{ success, data: { marked: true } }` | Yes | Ready | Updates read receipt in database |

---

## 9. Locations, Attachments, Devices, Notifications, Search, Health

| Method & Path | Auth & Roles | Request Schema | Response Schema | Tested | Web Status | Limitations / Dependencies |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `POST /locations/share` | JWT Bearer | `{ channelId?, conversationId?, latitude, longitude, label?, accuracy? }` | `{ success, data: Message }` | Yes | Integrated | Emits `message:new` with map coordinates |
| `POST /locations/nearby/opt-in` | JWT Bearer | `{ enabled, radiusKm? }` | `{ success, data: { nearbyDiscoveryEnabled } }` | Yes | Ready | Mobile location services |
| `POST /attachments/authorize-upload` | JWT Bearer | `{ filename, mimeType, byteSize, channelId?, conversationId? }` | `{ success, data: { attachmentId, uploadUrl } }` | Yes | Ready | Max 25MB file upload limit enforced |
| `POST /attachments/:id/complete` | JWT Bearer | None | `{ success, data: Attachment }` | Yes | Ready | Confirms upload completion |
| `GET /attachments/:id/download-url` | JWT Bearer | None | `{ success, data: { downloadUrl } }` | Yes | Ready | Signed URL expires in 15 minutes |
| `POST /devices/token` | JWT Bearer | `{ token, platform: "ANDROID" \| "IOS" \| "WEB" }` | `{ success, data: Device }` | Yes | Ready | FCM / APNs token registration |
| `DELETE /devices/token/:token` | JWT Bearer | None | `{ success, data: { unregistered: true } }` | Yes | Ready | Unregisters push notification device |
| `GET /notifications` | JWT Bearer | Query: `?cursor=&limit=` | `{ success, data: Notification[] }` | Yes | Ready | Lists notifications |
| `PATCH /notifications/:id/read` | JWT Bearer | None | `{ success, data: Notification }` | Yes | Ready | Marks single notification as read |
| `PATCH /notifications/read-all` | JWT Bearer | None | `{ success, data: { readCount } }` | Yes | Ready | Marks all unread notifications as read |
| `PATCH /notifications/preferences` | JWT Bearer | `{ emailNotifications?, pushNotifications?, desktopNotifications? }` | `{ success, data: Preference }` | Yes | Ready | Notification settings |
| `GET /workspaces/:id/search` | JWT Bearer + Member | Query: `?q={query}` | `{ success, data: { messages, channels, members } }` | Yes | Integrated | Multi-entity workspace search |
| `GET /health` | Public | None | `{ success, data: { status: "ok", uptime } }` | Yes | Integrated | Liveness probe (HTTP 200) |
| `GET /health/ready` | Public | None | `{ success, data: { status: "ready", database: "healthy" } }` | Yes | Integrated | Readiness probe verifying PostgreSQL query |

---

## 10. Socket.IO Real-Time Gateway Contract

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
| `presence:changed` | `workspace:<id>` | `{ userId, status, lastSeenAt }` | Peer online/offline tracking | Yes | Integrated |
| `notification:new` | `user:<id>` | `Notification` | Direct push alert | Yes | Ready |

---

## 11. External Dependencies & Remaining Blockers Before Flutter

1. **Push Notifications (FCM / APNs)**:
   - Device token registration APIs (`/api/v1/devices/token`) are implemented and tested in the backend. Production dispatch requires configuring Firebase service account credentials (`FIREBASE_SERVICE_ACCOUNT_JSON`) or Apple APNs certs when Flutter client is deployed.
2. **Object Storage (S3 / R2 / GCS)**:
   - Presigned upload endpoint (`/api/v1/attachments/authorize-upload`) operates with local mock presigned URLs in development mode. S3 bucket credentials (`AWS_S3_BUCKET`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`) are required for production cloud storage.
3. **Flutter Client Phase (Mobile)**:
   - All backend APIs, DTOs, WebSockets, and database migrations are fully ready to support Flutter mobile client implementation.
