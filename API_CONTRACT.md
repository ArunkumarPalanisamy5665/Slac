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
- `POST /`: Send workspace invitation (`email`, `role`).
- `GET /`: List pending/revoked invitations (`ADMIN`, `OWNER`).
- `DELETE /:invitationId`: Revoke pending invitation.
- `POST /api/v1/invitations/:token/accept`: Accept invitation using token and join workspace.

### 3.5 Workspace Members (`/api/v1/workspaces/:workspaceId/members`)
- `GET /`: List workspace members (supports cursor pagination).
- `PATCH /:userId/role`: Change member role (`OWNER`, `ADMIN`). Protected against demoting final owner.
- `DELETE /:userId`: Remove member from workspace (`ADMIN`, `OWNER`, or self-leave).

### 3.6 Channels (`/api/v1/workspaces/:workspaceId/channels`)
- `POST /`: Create channel (`name`, `topic`, `type: PUBLIC|PRIVATE`).
- `GET /`: List accessible channels in workspace.
- `GET /:channelId`: Get channel details.
- `PATCH /:channelId`: Update channel topic, name, or archive state (`ADMIN`).
- `POST /:channelId/join`: Join a public channel.
- `POST /:channelId/leave`: Leave a channel.
- `GET /:channelId/members`: List channel members.
- `POST /:channelId/members`: Add user to private channel (`ADMIN` or existing member).
- `DELETE /:channelId/members/:userId`: Remove user from channel.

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
