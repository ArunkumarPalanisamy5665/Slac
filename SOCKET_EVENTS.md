# Socket.IO Real-Time Event Contract

Namespace: `/realtime` (default gateway)

## 1. Connection & Authentication Handshake
Clients must provide a valid JWT access token during connection handshake:

```javascript
// Web / Mobile Client Handshake
const socket = io("http://localhost:3000", {
  auth: {
    token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  },
  transports: ["websocket", "polling"]
});
```

- **Authentication Failure**: The socket connection is rejected immediately with `UNAUTHORIZED` if token is missing, expired, or invalid.
- **Heartbeat & Reconnection**: Standard engine.io ping/pong. On reconnect, the client re-authenticates and re-subscribes to authorized rooms.

## 2. Room Partitioning & Security
Clients cannot join arbitrary rooms without verified membership in PostgreSQL:

| Room Pattern | Access Requirement |
|---|---|
| `user:<userId>` | Automatically joined by authenticated user socket |
| `workspace:<workspaceId>` | Verified active workspace membership |
| `channel:<channelId>` | Verified active workspace membership AND channel membership (for public channels: non-guest workspace members only) |
| `conversation:<conversationId>` | Verified active direct/group DM participant |

## 3. Client to Server Events

### 3.1 Room Subscriptions
- **`channel:join`**
  - Payload: `{ "channelId": "uuid" }`
  - Ack: `({ "success": boolean, "error"?: string })`
- **`channel:leave`**
  - Payload: `{ "channelId": "uuid" }`
  - Ack: `({ "success": boolean })`
- **`conversation:join`**
  - Payload: `{ "conversationId": "uuid" }`
  - Ack: `({ "success": boolean, "error"?: string })`

### 3.2 Messaging
- **`message:send`**
  - Payload:
    ```json
    {
      "channelId": "uuid-optional",
      "conversationId": "uuid-optional",
      "content": "Hello team!",
      "clientMessageId": "client-uuid-v4",
      "type": "TEXT",
      "location": {
        "latitude": 37.7749,
        "longitude": -122.4194,
        "label": "HQ Office"
      }
    }
    ```
  - Ack callback (server persists before ack):
    ```json
    {
      "success": true,
      "clientMessageId": "client-uuid-v4",
      "message": {
        "id": "persisted-uuid",
        "createdAt": "2026-10-22T14:30:00Z"
      }
    }
    ```

### 3.3 Ephemeral & State Events
- **`typing:start`**: `{ "channelId"?: string, "conversationId"?: string }` (throttled to 1 event per 3 seconds).
- **`typing:stop`**: `{ "channelId"?: string, "conversationId"?: string }`.
- **`message:read`**: `{ "channelId"?: string, "conversationId"?: string, "messageId": string }`.

## 4. Server to Client Events

- **`message:new`**: Broadcast to `channel:<id>` or `conversation:<id>` once persisted.
  ```json
  {
    "id": "uuid",
    "clientMessageId": "client-uuid",
    "channelId": "uuid",
    "author": {
      "id": "uuid",
      "displayName": "Alex",
      "avatarUrl": "..."
    },
    "content": "Hello team!",
    "type": "TEXT",
    "createdAt": "2026-10-22T14:30:00Z"
  }
  ```
- **`message:updated`**: Broadcast on message edit `{ "id": string, "content": string, "editedAt": string }`.
- **`message:deleted`**: Broadcast on message delete `{ "id": string, "deletedAt": string }`.
- **`message:reaction`**: `{ "messageId": string, "userId": string, "emoji": string, "action": "ADDED" | "REMOVED" }`.
- **`user:typing`**: Broadcast to room `{ "userId": string, "displayName": string, "channelId"?: string, "conversationId"?: string }`. Auto-expires in client after 4 seconds.
- **`presence:changed`**: Broadcast to workspace `{ "userId": string, "status": "ONLINE" | "AWAY" | "OFFLINE", "lastSeenAt": string }`.
- **`notification:new`**: Sent directly to `user:<userId>` room for real-time alerts.

### 4.1 Channel Administration & Membership Lifecycle Events
- **`channel:updated`**: Broadcast to `channel:<id>` and `workspace:<id>` when metadata (name, topic) changes.
- **`channel:archived`**: Broadcast to `channel:<id>` and `workspace:<id>` when channel is archived. Ordinary posting and joining are halted.
- **`channel:unarchived`**: Broadcast to `channel:<id>` and `workspace:<id>` when channel is re-activated.
- **`channel:locked`**: Broadcast to `channel:<id>` and `workspace:<id>` `{ "channelId": string, "isLocked": true }`. Prevents new messages and attachments.
- **`channel:unlocked`**: Broadcast to `channel:<id>` and `workspace:<id>` `{ "channelId": string, "isLocked": false }`. Re-enables messaging.
- **`channel:deleted`**: Broadcast to `channel:<id>` and `workspace:<id>` on soft-delete. Sockets are forcibly evicted from `channel:<id>` room.
- **`channel:member_joined`**: Broadcast to `channel:<id>` when a user joins or is added.
- **`channel:member_left`**: Broadcast to `channel:<id>` when a member leaves or is removed.
- **`channel:invited`**: Sent directly to `user:<userId>` room when added to a channel.
- **`channel:access_revoked`**: Sent directly to `user:<userId>` room when removed from a channel; client socket is evicted from the channel room.
- **`channel:role_updated`**: Broadcast to `channel:<id>` and `user:<userId>` `{ "channelId": string, "userId": string, "role": "ADMIN" | "MEMBER" }`.

## 5. Idempotency & Delivery Guarantees
- The server checks `clientMessageId` within a conversation/channel before inserting.
- If duplicate is detected due to network retry, the existing persisted message record is returned immediately in the ack without duplicate inserts or re-broadcasts.
