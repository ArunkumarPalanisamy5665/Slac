# REST API Contract & Specification

All endpoints are prefixed with `/api/v1`.

## 1. Standard Response Envelope

### Success Response (HTTP 200 / 201)
```json
{
  "success": true,
  "message": "Resource retrieved or created successfully",
  "data": { ... },
  "meta": {
    "requestId": "c7a8b412-28b9-4a7b-84a9-83bc39871fa2",
    "pagination": {
      "nextCursor": "eyJpZCI6MTIzfQ==",
      "hasMore": true,
      "total": 42
    }
  }
}
```

### Failure Response (HTTP 4xx / 5xx)
```json
{
  "success": false,
  "message": "The request could not be completed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "email",
        "message": "email must be a valid email address"
      }
    ]
  },
  "meta": {
    "requestId": "c7a8b412-28b9-4a7b-84a9-83bc39871fa2"
  }
}
```

## 2. Standard Machine-Readable Error Codes
| Error Code | HTTP Status | Description |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Payload failed schema validation |
| `UNAUTHORIZED` | 401 | Missing, invalid, or expired access token |
| `FORBIDDEN` | 403 | Insufficient workspace or channel permissions |
| `NOT_FOUND` | 404 | Target entity does not exist |
| `CONFLICT` | 409 | Resource conflict (e.g. email or slug already taken) |
| `INVITATION_EXPIRED` | 400 / 410 | Invitation token expired or already used |
| `MEMBERSHIP_REQUIRED` | 403 | Action requires active membership in channel/conversation |
| `CANNOT_REMOVE_OWNER` | 403 | Action would leave workspace without an active owner |
| `RATE_LIMITED` | 429 | Exceeded request quota |
| `INTERNAL_ERROR` | 500 | Unhandled server exception (details masked from client) |

## 3. Core REST Endpoints

### 3.1 Authentication (`/api/v1/auth`)
- `POST /register`: Register a new user (`email`, `password`, `displayName`).
- `POST /login`: Authenticate (`email`, `password`). Returns `{ user, accessToken, refreshToken }` and sets HTTP-only cookie if requested.
- `POST /refresh`: Rotate refresh token (`refreshToken` body parameter or cookie). Returns new token pair.
- `POST /logout`: Invalidate refresh token session.
- `GET /me`: Returns currently authenticated user profile.

### 3.2 User Management (`/api/v1/users`)
- `GET /profile`: Get full profile.
- `PATCH /profile`: Update profile (`displayName`, `avatarUrl`, `statusText`).
- `GET /search?q={query}`: Search users across accessible workspaces.

### 3.3 Workspaces (`/api/v1/workspaces`)
- `POST /`: Create workspace (`name`, `slug`, `iconUrl`). Creator becomes `OWNER`.
- `GET /`: List workspaces the authenticated user belongs to.
- `GET /:workspaceId`: Get workspace details and member's role.
- `PATCH /:workspaceId`: Update workspace settings (`OWNER`, `ADMIN`).
- `DELETE /:workspaceId`: Soft delete/archive workspace (`OWNER` only).

### 3.4 Invitations (`/api/v1/workspaces/:workspaceId/invitations`)
- `POST /`: Send workspace invitation (`email`, `role`). Restricted to workspace `OWNER` or `ADMIN`.
- `GET /`: List pending/revoked invitations (`ADMIN`, `OWNER`).
- `DELETE /:invitationId`: Revoke pending invitation.
- `POST /api/v1/invitations/accept`: Accept invitation using token and join workspace (`token`, `workspaceId?`). Validates that authenticated user email matches invited email, validates token expiry and revocation status, verifies intended workspace, and uses atomic CAS concurrency protection to prevent duplicate membership.

### 3.5 Workspace Members (`/api/v1/workspaces/:workspaceId/members`)
- `GET /`: List workspace members (supports cursor pagination).
- `PATCH /:userId/role`: Change member role (`OWNER`, `ADMIN`). Protected against demoting final owner.
- `DELETE /:userId`: Remove member from workspace (`ADMIN`, `OWNER`, or self-leave).

### 3.6 Channels (`/api/v1/channels` & `/api/v1/workspaces/:workspaceId/channels`)
- `POST /api/v1/workspaces/:workspaceId/channels`: Create channel (`name`, `topic`, `description`, `type: PUBLIC|PRIVATE`). Creator becomes channel `ADMIN`. Guests cannot create channels.
- `GET /api/v1/workspaces/:workspaceId/channels`: List accessible channels in workspace.
- `GET /api/v1/channels/:channelId`: Get channel details (Strict privacy: private channels return 404 to non-members unless workspace owner/admin).
- `PATCH /api/v1/channels/:channelId`: Update channel topic, name, archive, or lock state (`ADMIN`).
- `POST /api/v1/channels/:channelId/join`: Join a public channel. Blocked for guest members (must be invited/added by admin), and blocked if archived or locked.
- `POST /api/v1/channels/:channelId/leave`: Leave a channel. Protected by transactional row-level lock against leaving as the last admin if other members exist.
- `GET /api/v1/channels/:channelId/members`: List channel members.
- `POST /api/v1/channels/:channelId/members`: Add single user to private channel (`userId`, `role?`). Blocked if archived or locked.
- `POST /api/v1/channels/:channelId/members/batch`: Add multiple selected members in single transaction (`userIds`, `role?`). Enforces max limits (100), rejects non-workspace members, rejects assigning ADMIN to guests, skips duplicates, and safely handles partial failures without leaking sensitive info.
- `POST /api/v1/channels/:channelId/members/bulk-workspace`: Bulk-add all eligible workspace members to channel (`role?`, `limit?`). Automatically excludes guests and skips existing members.
- `PATCH /api/v1/channels/:channelId/members/:userId/role`: Promote or demote channel admin/member (`role: ADMIN|MEMBER`). Protected by transactional row-level lock against demoting the last channel admin under concurrent requests.
- `DELETE /api/v1/channels/:channelId/members/:userId`: Remove user from channel. Protected against removing the last channel admin.
- `POST /api/v1/channels/:channelId/archive`: Archive channel; halts standard posting and joining while preserving history.
- `POST /api/v1/channels/:channelId/unarchive`: Unarchive channel and restore regular access.
- `POST /api/v1/channels/:channelId/lock`: Temporarily lock channel; blocks messages and file uploads while preserving visibility.
- `POST /api/v1/channels/:channelId/unlock`: Unlock channel.
- `DELETE /api/v1/channels/:channelId`: Soft-delete channel (`deletedAt`); restricted to workspace owner/admin or channel creator. Messages and audit logs preserved.

### 3.7 Conversations (`/api/v1/workspaces/:workspaceId/conversations`)
- `POST /direct`: Get or create 1-on-1 direct conversation with another member (`recipientId`).
- `POST /group`: Create group conversation (`name`, `memberIds`). Creator becomes group `ADMIN`.
- `GET /`: List conversations for the authenticated user.
- `GET /:conversationId`: Get conversation details and participants.
- `POST /:conversationId/members`: Add members to group DM (`ADMIN` only).
- `DELETE /:conversationId/members/:userId`: Remove member from group DM (`ADMIN` or self-leave).
- `PATCH /:conversationId/members/:userId/role`: Promote/demote group admin.

### 3.8 Messages (`/api/v1/messages`)
- `GET /channels/:channelId`: Get paginated message history (`cursor`, `limit`).
- `POST /channels/:channelId`: Send message (`content`, `clientMessageId`, `replyToId`).
- `GET /conversations/:conversationId`: Get paginated direct/group message history.
- `POST /conversations/:conversationId`: Send message to conversation.
- `PATCH /:messageId`: Edit message content (author only).
- `DELETE /:messageId`: Soft-delete message (author or workspace admin).
- `POST /:messageId/reactions`: Add emoji reaction.
- `DELETE /:messageId/reactions/:emoji`: Remove emoji reaction.

### 3.9 Locations (`/api/v1/locations`)
- `POST /share`: Send explicit location message (`latitude`, `longitude`, `label`, `accuracy`, `channelId` or `conversationId`).
- `POST /nearby-discovery/opt-in`: Opt into temporary nearby member discovery with radius and expiration.

### 3.10 Notifications & Devices (`/api/v1/notifications`, `/api/v1/devices`)
- `GET /api/v1/notifications`: List unread/recent notifications.
- `PATCH /api/v1/notifications/:id/read`: Mark notification as read.
- `POST /api/v1/devices/token`: Register FCM / APNs device push token (`token`, `platform: ANDROID | IOS | WEB`).
- `DELETE /api/v1/devices/token`: Unregister device push token.

### 3.11 Health & Readiness (`/api/v1/health`)
- `GET /api/v1/health`: Liveness probe (HTTP 200).
- `GET /api/v1/health/ready`: Readiness probe verifying PostgreSQL connection.
