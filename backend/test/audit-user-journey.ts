import { io, Socket } from "socket.io-client";

const BACKEND_URL = "http://localhost:3000";
const WEB_URL = "http://localhost:3001";

interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
  error?: {
    code: string;
    details?: any;
  };
  meta?: {
    requestId: string;
    nextCursor?: string;
  };
}

async function request<T = any>(
  url: string,
  method: string,
  body?: any,
  token?: string,
  extraHeaders?: Record<string, string>,
): Promise<{ status: number; body: ApiResponse<T>; headers: Headers }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extraHeaders || {}),
  };

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const responseBody = await res.json().catch(() => null);
  return { status: res.status, body: responseBody, headers: res.headers };
}

async function runAudit() {
  console.log(
    "===============================================================",
  );
  console.log(
    "   SLAC AUDIT: FULL USER JOURNEY & REAL-TIME INTEGRATION TEST  ",
  );
  console.log(
    "===============================================================\n",
  );

  const timestamp = Date.now();
  const aliceEmail = `alice.${timestamp}@slac.test`;
  const bobEmail = `bob.${timestamp}@slac.test`;
  const password = "Password123!";

  // -------------------------------------------------------------------------
  // 1. REGISTER & LOGIN
  // -------------------------------------------------------------------------
  console.log(
    "▶ Step 1: Register and Authenticate User A (Alice) and User B (Bob)...",
  );

  const regAlice = await request(
    `${BACKEND_URL}/api/v1/auth/register`,
    "POST",
    {
      email: aliceEmail,
      password,
      displayName: "Alice Auditor",
    },
  );
  if (regAlice.status !== 201)
    throw new Error(`Register Alice failed: ${JSON.stringify(regAlice.body)}`);
  const aliceId = regAlice.body.data.id;
  console.log(`  ✓ Registered Alice: ${aliceEmail} (ID: ${aliceId})`);

  const regBob = await request(`${BACKEND_URL}/api/v1/auth/register`, "POST", {
    email: bobEmail,
    password,
    displayName: "Bob Collaborator",
  });
  if (regBob.status !== 201)
    throw new Error(`Register Bob failed: ${JSON.stringify(regBob.body)}`);
  const bobId = regBob.body.data.id;
  console.log(`  ✓ Registered Bob: ${bobEmail} (ID: ${bobId})`);

  const loginAlice = await request(`${BACKEND_URL}/api/v1/auth/login`, "POST", {
    email: aliceEmail,
    password,
    isMobile: true,
  });
  if (loginAlice.status !== 200)
    throw new Error(`Login Alice failed: ${JSON.stringify(loginAlice.body)}`);
  const aliceToken = loginAlice.body.data.accessToken;
  const aliceRefreshToken = loginAlice.body.data.refreshToken;
  console.log("  ✓ Alice logged in, received JWT access and refresh tokens.");

  const loginBob = await request(`${BACKEND_URL}/api/v1/auth/login`, "POST", {
    email: bobEmail,
    password,
    isMobile: true,
  });
  if (loginBob.status !== 200)
    throw new Error(`Login Bob failed: ${JSON.stringify(loginBob.body)}`);
  const bobToken = loginBob.body.data.accessToken;
  console.log("  ✓ Bob logged in, received JWT access and refresh tokens.\n");

  // -------------------------------------------------------------------------
  // 2. CREATE WORKSPACE
  // -------------------------------------------------------------------------
  console.log("▶ Step 2: Create Workspace and Verify Ownership...");
  const wsSlug = `audit-corp-${timestamp}`;
  const createWs = await request(
    `${BACKEND_URL}/api/v1/workspaces`,
    "POST",
    { name: "Audit Corporation", slug: wsSlug },
    aliceToken,
  );
  if (createWs.status !== 201)
    throw new Error(
      `Create workspace failed: ${JSON.stringify(createWs.body)}`,
    );
  const workspaceId = createWs.body.data.id;
  console.log(
    `  ✓ Workspace created: "Audit Corporation" (ID: ${workspaceId})`,
  );

  const getWs = await request(
    `${BACKEND_URL}/api/v1/workspaces/${workspaceId}`,
    "GET",
    undefined,
    aliceToken,
  );
  if (getWs.body.data.currentUserRole !== "OWNER") {
    throw new Error(
      `Expected Alice to have OWNER role, got: ${getWs.body.data.currentUserRole}`,
    );
  }
  console.log("  ✓ Confirmed Alice has OWNER role.\n");

  // -------------------------------------------------------------------------
  // 3. INVITE AND MANAGE MEMBERS
  // -------------------------------------------------------------------------
  console.log("▶ Step 3: Invite Bob, Accept Invitation, and Promote Role...");
  const inviteRes = await request(
    `${BACKEND_URL}/api/v1/workspaces/${workspaceId}/invitations`,
    "POST",
    { email: bobEmail, role: "MEMBER" },
    aliceToken,
  );
  if (inviteRes.status !== 201)
    throw new Error(`Invite failed: ${JSON.stringify(inviteRes.body)}`);
  const inviteToken = inviteRes.body.data.token;
  console.log(`  ✓ Alice generated workspace invitation for ${bobEmail}`);

  // Bob accepts invitation
  const acceptRes = await request(
    `${BACKEND_URL}/api/v1/invitations/accept`,
    "POST",
    { token: inviteToken },
    bobToken,
  );
  if (acceptRes.status !== 200)
    throw new Error(
      `Accept invitation failed: ${JSON.stringify(acceptRes.body)}`,
    );
  console.log("  ✓ Bob accepted invitation and joined workspace.");

  // Alice promotes Bob to ADMIN
  const promoteRes = await request(
    `${BACKEND_URL}/api/v1/workspaces/${workspaceId}/members/${bobId}/role`,
    "PATCH",
    { role: "ADMIN" },
    aliceToken,
  );
  if (promoteRes.status !== 200)
    throw new Error(`Promote failed: ${JSON.stringify(promoteRes.body)}`);
  console.log("  ✓ Alice promoted Bob to ADMIN role.\n");

  // -------------------------------------------------------------------------
  // 4. CHANNELS: PUBLIC & PRIVATE WITH PERMISSION CHECKS
  // -------------------------------------------------------------------------
  console.log("▶ Step 4: Channels Creation, Access, and Permission Denial...");
  // Alice creates public channel
  const pubChanRes = await request(
    `${BACKEND_URL}/api/v1/workspaces/${workspaceId}/channels`,
    "POST",
    { name: "announcements", topic: "Company news", type: "PUBLIC" },
    aliceToken,
  );
  const pubChanId = pubChanRes.body.data.id;
  console.log(`  ✓ Created public channel: #announcements (${pubChanId})`);

  // Alice creates private channel
  const privChanRes = await request(
    `${BACKEND_URL}/api/v1/workspaces/${workspaceId}/channels`,
    "POST",
    { name: "secret-ops", topic: "Restricted", type: "PRIVATE" },
    aliceToken,
  );
  const privChanId = privChanRes.body.data.id;
  console.log(`  ✓ Created private channel: #secret-ops (${privChanId})`);

  // Bob tries to read messages from private channel without being a member -> 403 Forbidden
  const forbiddenRead = await request(
    `${BACKEND_URL}/api/v1/channels/${privChanId}/messages`,
    "GET",
    undefined,
    bobToken,
  );
  if (forbiddenRead.status !== 403) {
    throw new Error(
      `Expected 403 Forbidden for uninvited private channel, got: ${forbiddenRead.status}`,
    );
  }
  console.log(
    `  ✓ Permission-denied verified: Bob received honest HTTP 403 for private channel access.`,
  );

  // Alice adds Bob to private channel
  const addMemRes = await request(
    `${BACKEND_URL}/api/v1/channels/${privChanId}/members`,
    "POST",
    { userId: bobId },
    aliceToken,
  );
  if (addMemRes.status !== 201)
    throw new Error(
      `Add member to channel failed: ${JSON.stringify(addMemRes.body)}`,
    );
  console.log("  ✓ Alice added Bob to #secret-ops.");

  // Bob can now access private channel
  const allowedRead = await request(
    `${BACKEND_URL}/api/v1/channels/${privChanId}/messages`,
    "GET",
    undefined,
    bobToken,
  );
  if (allowedRead.status !== 200)
    throw new Error(`Expected 200 OK after being added to channel`);
  console.log("  ✓ Bob now has verified access to #secret-ops.\n");

  // -------------------------------------------------------------------------
  // 5. DIRECT CONVERSATIONS
  // -------------------------------------------------------------------------
  console.log("▶ Step 5: Direct Conversations (1-on-1 DM)...");
  const dmRes = await request(
    `${BACKEND_URL}/api/v1/workspaces/${workspaceId}/conversations/direct`,
    "POST",
    { recipientId: bobId },
    aliceToken,
  );
  if (dmRes.status !== 201)
    throw new Error(
      `Create direct conversation failed: ${JSON.stringify(dmRes.body)}`,
    );
  const conversationId = dmRes.body.data.id;
  console.log(
    `  ✓ Direct conversation created between Alice and Bob (${conversationId})`,
  );

  const bobDMs = await request(
    `${BACKEND_URL}/api/v1/workspaces/${workspaceId}/conversations`,
    "GET",
    undefined,
    bobToken,
  );
  const foundConv = bobDMs.body.data.find((c: any) => c.id === conversationId);
  if (!foundConv)
    throw new Error("Bob could not find DM thread created by Alice");
  console.log(
    "  ✓ Verified DM thread is visible in Bob's conversations list.\n",
  );

  // -------------------------------------------------------------------------
  // 6. REAL-TIME MESSAGING BETWEEN TWO SOCKET CLIENTS
  // -------------------------------------------------------------------------
  console.log(
    "▶ Step 6: Live Real-Time Messaging & Typing Between Two Clients...",
  );

  await new Promise<void>((resolve, reject) => {
    const socketAlice = io(BACKEND_URL, {
      auth: { token: aliceToken },
      transports: ["websocket"],
    });

    const socketBob = io(BACKEND_URL, {
      auth: { token: bobToken },
      transports: ["websocket"],
    });

    let typingReceived = false;
    let messageReceived = false;

    function whenConnected(s: Socket, cb: () => void) {
      if (s.connected) cb();
      else s.once("connect", cb);
    }

    whenConnected(socketBob, () => {
      // Bob joins channel
      socketBob.emit("channel:join", { channelId: pubChanId }, (ack: any) => {
        if (!ack.success)
          return reject(
            new Error("Bob failed to join channel room: " + ack.error),
          );
        console.log("  ✓ Socket Bob joined channel room.");

        // Listen for typing from Alice
        socketBob.on("user:typing", (typingData: any) => {
          if (typingData.userId === aliceId) {
            typingReceived = true;
            console.log(
              `  ✓ Socket Bob received real-time typing indicator: "${typingData.displayName} is typing..."`,
            );
          }
        });

        // Listen for message from Alice
        socketBob.on("message:new", (msg: any) => {
          if (msg.content === "Real-time message across clients!") {
            messageReceived = true;
            console.log(
              `  ✓ Socket Bob received live message: "${msg.content}" by ${msg.author?.displayName || "Alice"}`,
            );

            socketAlice.close();
            socketBob.close();

            if (typingReceived && messageReceived) {
              resolve();
            } else {
              reject(
                new Error(
                  `Received message but typingReceived is ${typingReceived}`,
                ),
              );
            }
          }
        });

        // Now that Bob is listening, have Alice join and send typing + message
        whenConnected(socketAlice, () => {
          console.log("  ✓ Socket Alice connected.");
          socketAlice.emit("channel:join", { channelId: pubChanId }, () => {
            socketAlice.emit("typing:start", { channelId: pubChanId });

            setTimeout(() => {
              socketAlice.emit(
                "message:send",
                {
                  channelId: pubChanId,
                  content: "Real-time message across clients!",
                  clientMessageId: `client-msg-${timestamp}`,
                },
                (sendAck: any) => {
                  if (!sendAck.success)
                    return reject(
                      new Error(
                        "Alice message:send ack failed: " + sendAck.error,
                      ),
                    );
                  console.log(
                    "  ✓ Socket Alice message persisted and acknowledged by server.",
                  );
                },
              );
            }, 300);
          });
        });
      });
    });

    setTimeout(() => {
      socketAlice.close();
      socketBob.close();
      reject(
        new Error(
          `Timeout waiting for real-time socket events (typing: ${typingReceived}, msg: ${messageReceived})`,
        ),
      );
    }, 8000);
  });
  console.log("  ✓ Live messaging and typing verification succeeded.\n");

  // -------------------------------------------------------------------------
  // 7. REST MESSAGE RETRIEVAL & REACTIONS
  // -------------------------------------------------------------------------
  console.log("▶ Step 7: REST Message Retrieval & Emoji Reactions...");
  const history = await request(
    `${BACKEND_URL}/api/v1/channels/${pubChanId}/messages`,
    "GET",
    undefined,
    bobToken,
  );
  if (history.status !== 200 || !history.body.data.length) {
    throw new Error("Bob could not retrieve message history");
  }
  const lastMsg = history.body.data[history.body.data.length - 1];
  console.log(
    `  ✓ Bob fetched message history (${history.body.data.length} messages)`,
  );

  const reactRes = await request(
    `${BACKEND_URL}/api/v1/messages/${lastMsg.id}/reactions`,
    "POST",
    { emoji: "🚀" },
    bobToken,
  );
  if (reactRes.status !== 201) throw new Error("Add reaction failed");
  console.log(`  ✓ Bob reacted with 🚀 to message ${lastMsg.id}.\n`);

  // -------------------------------------------------------------------------
  // 8. LOGOUT, SESSION REFRESH & UNAUTHORIZED ACCESS
  // -------------------------------------------------------------------------
  console.log("▶ Step 8: Token Refresh, Replay Protection, and Logout...");

  // Refresh token rotation
  const refreshRes = await request(
    `${BACKEND_URL}/api/v1/auth/refresh`,
    "POST",
    {
      refreshToken: aliceRefreshToken,
      isMobile: true,
    },
  );
  if (refreshRes.status !== 200) throw new Error("Token refresh failed");
  const newAliceToken = refreshRes.body.data.accessToken;
  const newAliceRefreshToken = refreshRes.body.data.refreshToken;
  console.log("  ✓ Successfully rotated refresh token.");

  // Replay protection: old refresh token should be rejected
  const replayRes = await request(
    `${BACKEND_URL}/api/v1/auth/refresh`,
    "POST",
    {
      refreshToken: aliceRefreshToken,
      isMobile: true,
    },
  );
  if (replayRes.status !== 401) {
    throw new Error(
      `Expected 401 for refresh token replay, got: ${replayRes.status}`,
    );
  }
  console.log(
    "  ✓ Security verified: Old refresh token rejected with HTTP 401.",
  );

  // Logout
  const logoutRes = await request(
    `${BACKEND_URL}/api/v1/auth/logout`,
    "POST",
    undefined,
    newAliceToken,
  );
  if (logoutRes.status !== 200) throw new Error("Logout failed");
  console.log("  ✓ User logged out successfully.");

  // Unauthorized access
  const unauthRes = await request(`${BACKEND_URL}/api/v1/auth/me`, "GET");
  if (unauthRes.status !== 401) {
    throw new Error(
      `Expected 401 for unauthenticated request, got: ${unauthRes.status}`,
    );
  }
  console.log(
    "  ✓ Confirmed unauthenticated requests fail with honest HTTP 401.\n",
  );

  // -------------------------------------------------------------------------
  // 9. NEXT.JS BFF PROXY & SECURE COOKIE VERIFICATION
  // -------------------------------------------------------------------------
  console.log("▶ Step 9: Next.js BFF Proxy & Secure Cookie Verification...");

  // Login via Next.js BFF
  const bffLoginRes = await fetch(`${WEB_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: bobEmail, password }),
  });
  if (!bffLoginRes.ok)
    throw new Error(`BFF Login failed: ${bffLoginRes.status}`);

  const setCookieHeader = bffLoginRes.headers.get("set-cookie") || "";
  if (
    !setCookieHeader.includes("slac_access_token") ||
    !setCookieHeader.includes("HttpOnly")
  ) {
    throw new Error("BFF login did not set secure HttpOnly access cookie");
  }
  console.log(
    "  ✓ Next.js BFF login sets HttpOnly cookies (zero tokens in localStorage).",
  );

  // Extract cookies to test proxy
  const cookies = setCookieHeader
    .split(", ")
    .map((c) => c.split(";")[0])
    .join("; ");

  // Call /api/auth/me via BFF
  const bffMeRes = await fetch(`${WEB_URL}/api/auth/me`, {
    headers: { Cookie: cookies },
  });
  const bffMe = await bffMeRes.json();
  if (!bffMe.success || bffMe.data.id !== bobId) {
    throw new Error("BFF /api/auth/me returned invalid session");
  }
  console.log(
    `  ✓ Next.js BFF /api/auth/me returned authenticated user (${bffMe.data.displayName}).`,
  );

  // Call /api/proxy/workspaces via BFF
  const bffProxyRes = await fetch(`${WEB_URL}/api/proxy/workspaces`, {
    headers: { Cookie: cookies },
  });
  const bffWs = await bffProxyRes.json();
  if (!bffProxyRes.ok || !bffWs.success) {
    throw new Error("BFF proxy failed to proxy /api/v1/workspaces");
  }
  console.log(
    `  ✓ Next.js BFF universal proxy successfully forwarded request to NestJS backend.`,
  );

  // Test honest failure in BFF: invalid credentials
  const bffFailRes = await fetch(`${WEB_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: bobEmail, password: "WrongPassword999!" }),
  });
  if (bffFailRes.status !== 401) {
    throw new Error(
      `Expected 401 from BFF for bad credentials, got: ${bffFailRes.status}`,
    );
  }
  const failBody = await bffFailRes.json();
  if (failBody.success !== false) {
    throw new Error("Expected failure envelope with success: false");
  }
  console.log(
    "  ✓ Honest error handling verified: BFF forwarded genuine 401 Unauthorized envelope.\n",
  );

  console.log(
    "===============================================================",
  );
  console.log("   ALL USER JOURNEY & REAL-TIME AUDIT CHECKS PASSED (100%)    ");
  console.log(
    "===============================================================",
  );
}

runAudit()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\n❌ AUDIT FAILED:", err);
    process.exit(1);
  });
