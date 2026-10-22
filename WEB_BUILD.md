# Web Frontend Implementation Report — Phase 1 (Slack-Like Web Application)

## 1. Overview & Architecture

Phase 1 of the web client has been implemented inside `web/` as a full-fledged Next.js (App Router, React 19) web application styled with Tailwind CSS v4. It connects directly to the NestJS backend on `http://localhost:3000` with zero mocks, strictly following `API_CONTRACT.md` and `SOCKET_EVENTS.md`.

```
Browser Client (Next.js App Router)
  ├── UI Components (Slack Aubergine Theme, Modals, Message Feed)
  ├── Client Contexts (AuthContext, WorkspaceContext, SocketContext)
  └── Next.js BFF API Routes (`/api/auth/*` & `/api/proxy/*`)
        │
        ├── Sets/reads secure HTTP-Only cookies (`slac_access_token`, `slac_refresh_token`)
        │   [Zero tokens in browser localStorage]
        └── Proxies requests to NestJS Backend (`http://localhost:3000/api/v1/...`)
              ├── Automatically performs refresh token rotation on HTTP 401
              └── Propagates correlation IDs (`x-request-id`)
```

---

## 2. Security & Session Management (BFF Pattern)

Per project guidelines: **"Keep access tokens out of localStorage."**

1. **HTTP-Only Cookies**:
   - `slac_access_token`: 15-minute expiry, `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`.
   - `slac_refresh_token`: 7-day expiry, `httpOnly: true`, `sameSite: 'lax'`, `path: '/'`.
2. **Transparent Refresh**:
   - If an API request to the backend returns a `401 Unauthorized`, the Next.js proxy route automatically calls the backend's `/api/v1/auth/refresh` using the refresh cookie, updates both cookies, and retries the original request.
3. **Socket.IO Handshake Token**:
   - `/api/auth/token` delivers the active short-lived token in-memory to the client runtime exclusively for the WebSocket handshake query (`auth: { token }`), never persisting it to disk or browser storage.

---

## 3. UI System & Aesthetics (Slack-Exact Visual Design)

- **Palette**:
  - Main Workspace Sidebar: Aubergine `#3F0E40` / `#350d36` with active pill indicators and unread badges.
  - Channel / Conversation Sidebar: Deep Plum `#350d36` / `#220023` with channel `#` hashes and lock icons for private channels.
  - Presence: Slack Green `#2BAC76` (online indicator) and outline (offline indicator).
  - Main Panel: `#FFFFFF` (light mode) with Slack neutral border `#E2E8F0` / `#CBD5E1`.
- **Responsive Layout**:
  - Left icon bar: Workspace switcher with unread notification badges, Add Workspace modal, and User Status/Profile popup.
  - Channels sidebar: Workspace header, Quick Search trigger, Channels collapsible section with "Create Channel" modal, Direct Messages section with "Start Direct Message" member selector, and active channel highlight.
  - Header: Channel/DM name, member count, topic, real-time connection badge (Live / Reconnecting).
  - Main Message Feed: Grouped messages with avatars, timestamps, edited badges, location coordinates embed with Google Maps links, and message input box with rich actions (Location Share, Emoji trigger).

---

## 4. Real-time Features (Socket.IO)

Directly integrated with the NestJS gateway (`/` namespace):
- **Events Subscribed**:
  - `message:new`: Appends incoming channel or DM message instantaneously.
  - `typing:update`: Shows live typing status (`"<User> is typing..."`).
  - `presence:update`: Live online/offline status updates for workspace peers.
- **Events Emitted**:
  - `channel:join` & `channel:leave`: Room joining for live channel streaming.
  - `conversation:join` & `conversation:leave`: Direct message room streaming.
  - `typing:start` & `typing:stop`: Debounced typing broadcasts.

---

## 5. Endpoints & Features Verified Live Against NestJS Backend

| Feature | Endpoint / Event | Live Verification Result |
| :--- | :--- | :--- |
| **Login** | `POST /api/auth/login` -> backend `/api/v1/auth/login` | 200 OK — HTTP-only cookies stored |
| **Profile** | `GET /api/auth/me` -> backend `/api/v1/auth/me` | 200 OK — Returns authenticated user profile |
| **Token Refresh** | `POST /api/v1/auth/refresh` | Automatic transparent retry on 401 |
| **Logout** | `POST /api/auth/logout` -> backend `/api/v1/auth/logout` | 200 OK — Session revoked, cookies cleared |
| **Workspaces** | `GET /api/proxy/workspaces` | 200 OK — Returns user's workspaces |
| **Channels** | `GET /api/proxy/workspaces/:id/channels` | 200 OK — Lists public & private channels |
| **Messages** | `GET /api/proxy/channels/:id/messages` | 200 OK — Cursor-paginated message history |
| **Send Message** | `POST /api/proxy/channels/:id/messages` | 201 Created — Dispatched & broadcast |
| **Location Sharing**| `POST /api/proxy/locations/share` | 201 Created — Formats geo-point & sends message |
| **Conversations** | `GET /api/proxy/workspaces/:id/conversations` | 200 OK — Returns DM & Group DM threads |

---

## 6. How to Run Locally

### Start Backend:
```bash
cd backend
npm run start:dev
# Running on http://localhost:3000
```

### Start Web Client:
```bash
cd web
npm install
npm run dev
# Running on http://localhost:3001
```

### Test Accounts:
- **Owner**: `owner@slac.test` / `Password123!`
- **Member**: `member@slac.test` / `Password123!`
*(Quick demo-login buttons are built directly into the login screen).*

---

## 7. Build and Quality Gate Status

- **TypeScript Compilation**: `npm run build` completed with zero type errors.
- **ESLint**: `npm run lint` completed with `0 errors, 0 warnings`.
- **All 14 Static & Dynamic Next.js Routes**: Successfully built into production standalone package.
