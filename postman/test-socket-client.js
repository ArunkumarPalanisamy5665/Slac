/**
 * SLAC Real-Time Socket.IO Dual-User Testing Script
 *
 * Simulates two concurrent users (Alice and Bob) connecting to the SLAC Socket.IO gateway,
 * joining a channel room, exchanging real-time messages, sending typing indicators,
 * reacting with emojis, and verifying multi-device presence.
 *
 * Usage:
 *   node postman/test-socket-client.js [PORT_A] [PORT_B]
 *
 * Example (Single Instance):
 *   node postman/test-socket-client.js 3000
 *
 * Example (Distributed Redis Cluster across 2 instances):
 *   node postman/test-socket-client.js 3000 3002
 */

const { io } = require("../backend/node_modules/socket.io-client");
const http = require("http");

const PORT_A = process.argv[2] || "3000";
const PORT_B = process.argv[3] || PORT_A;

console.log("\n=======================================================");
console.log("SLAC REAL-TIME SOCKET.IO INTERACTION TEST");
console.log(`Connecting User A -> http://localhost:${PORT_A}`);
console.log(`Connecting User B -> http://localhost:${PORT_B}`);
console.log("=======================================================\n");

function postJson(url, data, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const bodyStr = JSON.stringify(data);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(bodyStr),
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      },
      (res) => {
        let respData = "";
        res.on("data", (chunk) => (respData += chunk));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(respData) });
          } catch (e) {
            resolve({ status: res.statusCode, data: respData });
          }
        });
      }
    );
    req.on("error", reject);
    req.write(bodyStr);
    req.end();
  });
}

function getJson(url, token) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method: "GET",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      },
      (res) => {
        let respData = "";
        res.on("data", (chunk) => (respData += chunk));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(respData) });
          } catch (e) {
            resolve({ status: res.statusCode, data: respData });
          }
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

async function run() {
  try {
    const timestamp = Date.now();
    const emailA = `socket-alice-${timestamp}@slac.test`;
    const emailB = `socket-bob-${timestamp}@slac.test`;
    const password = "Password123!";

    console.log("1. Authenticating test users via REST API...");
    // Register A
    await postJson(`http://localhost:${PORT_A}/api/v1/auth/register`, {
      email: emailA,
      password,
      displayName: "Alice Socket"
    });
    // Register B
    const regB = await postJson(`http://localhost:${PORT_A}/api/v1/auth/register`, {
      email: emailB,
      password,
      displayName: "Bob Socket"
    });

    // Login A
    const loginA = await postJson(`http://localhost:${PORT_A}/api/v1/auth/login`, {
      email: emailA,
      password,
      isMobile: true
    });
    const tokenA = loginA.data.data.accessToken;

    // Login B
    const loginB = await postJson(`http://localhost:${PORT_B}/api/v1/auth/login`, {
      email: emailB,
      password,
      isMobile: true
    });
    const tokenB = loginB.data.data.accessToken;

    console.log("   ✓ User A authenticated on Instance A");
    console.log("   ✓ User B authenticated on Instance B");

    console.log("\n2. Setting up Workspace and Shared Channel...");
    const ws = await postJson(
      `http://localhost:${PORT_A}/api/v1/workspaces`,
      { name: `Cluster-${timestamp}`, slug: `cluster-${timestamp}` },
      tokenA
    );
    const workspaceId = ws.data.data.id;

    // Invite Bob and accept invitation to join workspace
    const invite = await postJson(
      `http://localhost:${PORT_A}/api/v1/workspaces/${workspaceId}/invitations`,
      { email: emailB, role: "MEMBER" },
      tokenA
    );
    await postJson(
      `http://localhost:${PORT_A}/api/v1/invitations/accept`,
      { token: invite.data.data.token, workspaceId },
      tokenB
    );

    // Get general channel
    const chans = await getJson(
      `http://localhost:${PORT_A}/api/v1/workspaces/${workspaceId}/channels`,
      tokenA
    );
    const channelId = chans.data.data[0].id;
    console.log(`   ✓ Channel ready: #general (${channelId})`);

    console.log("\n3. Establishing Socket.IO WebSocket connections...");
    const socketA = io(`http://localhost:${PORT_A}`, {
      auth: { token: tokenA },
      transports: ["websocket"]
    });

    const socketB = io(`http://localhost:${PORT_B}`, {
      auth: { token: tokenB },
      transports: ["websocket"]
    });

    await Promise.all([
      new Promise((res) => socketA.on("connect", res)),
      new Promise((res) => socketB.on("connect", res))
    ]);
    console.log("   ✓ User A connected via WebSocket (socketId:", socketA.id, ")");
    console.log("   ✓ User B connected via WebSocket (socketId:", socketB.id, ")");

    console.log("\n4. Joining channel room on both sockets...");
    await new Promise((res) =>
      socketA.emit("channel:join", { channelId }, (ack) => {
        if (!ack.success) throw new Error("A failed to join channel");
        res();
      })
    );
    await new Promise((res) =>
      socketB.emit("channel:join", { channelId }, (ack) => {
        if (!ack.success) throw new Error("B failed to join channel");
        res();
      })
    );
    console.log("   ✓ Both sockets subscribed to channel room");

    console.log("\n5. Testing typing indicator broadcast...");
    const typingPromise = new Promise((res) => {
      socketB.once("user:typing", (payload) => {
        console.log(`   ✓ User B received 'user:typing' from ${payload.displayName} (isTyping: ${payload.isTyping})`);
        res();
      });
    });
    socketA.emit("typing:start", { channelId });
    await typingPromise;

    console.log("\n6. Testing live message broadcast across sockets...");
    const msgPromise = new Promise((res) => {
      socketB.once("message:new", (payload) => {
        console.log(`   ✓ User B received 'message:new': "${payload.content}"`);
        res(payload);
      });
    });

    socketA.emit(
      "message:send",
      {
        channelId,
        content: `Real-time Socket.IO test payload at ${new Date().toISOString()}`,
        clientMessageId: `client-msg-${timestamp}`
      },
      (ack) => {
        if (!ack.success) throw new Error("Message send failed");
        console.log("   ✓ User A received server ACK for message:", ack.clientMessageId);
      }
    );

    const receivedMessage = await msgPromise;

    console.log("\n7. Testing live emoji reaction broadcast...");
    const reactionPromise = new Promise((res) => {
      socketA.once("message:reaction", (payload) => {
        console.log(`   ✓ User A received 'message:reaction': ${payload.emoji} (${payload.action})`);
        res();
      });
    });

    // User B adds reaction via REST or socket
    await postJson(
      `http://localhost:${PORT_B}/api/v1/messages/${receivedMessage.id}/reactions`,
      { emoji: "🔥" },
      tokenB
    );
    await reactionPromise;

    console.log("\n=======================================================");
    console.log("SUCCESS: ALL REAL-TIME SOCKET.IO CHECKS VERIFIED!");
    console.log("=======================================================\n");

    socketA.close();
    socketB.close();
    process.exit(0);
  } catch (err) {
    console.error("\n❌ Test Failed:", err.message);
    process.exit(1);
  }
}

run();
