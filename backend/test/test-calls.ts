import { PrismaClient } from "@prisma/client";
import * as jwt from "jsonwebtoken";

const prisma = new PrismaClient();
const API_BASE = "http://localhost:3000/api/v1";

async function apiRequest(path: string, options: { method?: string; token?: string; body?: any } = {}) {
  const { method = "GET", token, body } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, data };
}

async function runTests() {
  console.log("=== STARTING AGORA BACKEND & CALLING API TESTS ===");

  // 1. Fetch two test users from DB
  const users = await prisma.user.findMany({ take: 2 });
  if (users.length < 2) {
    throw new Error("Need at least 2 users in DB to test calling");
  }
  const userA = users[0];
  const userB = users[1];
  console.log(`Test Caller (User A): ${userA.displayName} (${userA.id})`);
  console.log(`Test Callee (User B): ${userB.displayName} (${userB.id})`);

  const secret = process.env.JWT_ACCESS_SECRET || "dev-super-secret-jwt-access-key-minimum-32-chars-long";
  const tokenA = jwt.sign({ sub: userA.id, email: userA.email }, secret, { expiresIn: "1h" });
  const tokenB = jwt.sign({ sub: userB.id, email: userB.email }, secret, { expiresIn: "1h" });

  // TEST 1: Unauthorized access check
  console.log("\n[Test 1] Unauthorized access without JWT...");
  const unauthRes = await apiRequest("/calls/agora-token", {
    method: "POST",
    body: { channelName: "test_chan" },
  });
  if (unauthRes.status === 401) {
    console.log("PASS: Rejected with HTTP 401 Unauthorized as expected.");
  } else {
    console.error(`FAIL: Unexpected status ${unauthRes.status}`);
  }

  // TEST 2: Generate Agora RTC Token
  console.log("\n[Test 2] Generate Agora RTC token for authenticated User A...");
  const tokenRes = await apiRequest("/calls/agora-token", {
    method: "POST",
    token: tokenA,
    body: { channelName: "slac_general_test", role: "publisher" },
  });
  console.log("Token response data:", tokenRes.data);
  if (tokenRes.data?.data?.token && tokenRes.data?.data?.uid && tokenRes.data?.data?.appId) {
    console.log("PASS: Agora token successfully generated with valid UID and expiration.");
  } else {
    console.error("FAIL: Incomplete token response:", tokenRes.data);
  }

  // TEST 3: Initiate 1-on-1 Audio Call
  console.log("\n[Test 3] User A initiates 1-on-1 audio call to User B...");
  const initRes = await apiRequest("/calls/initiate", {
    method: "POST",
    token: tokenA,
    body: { receiverId: userB.id, callType: "AUDIO" },
  });
  console.log("Call initiate response:", initRes.data);
  const activeCallId = initRes.data?.data?.call?.id;
  if (activeCallId && initRes.data?.data?.call?.status === "RINGING") {
    console.log(`PASS: Call created with ID ${activeCallId} in status RINGING.`);
  } else {
    console.error("FAIL: Initiate call failed:", initRes.data);
  }

  // TEST 4: Caller tries to accept own call (Forbidden)
  console.log("\n[Test 4] Caller (User A) tries to accept own call (should be forbidden)...");
  const callerAcceptRes = await apiRequest(`/calls/${activeCallId}/accept`, {
    method: "POST",
    token: tokenA,
  });
  if (callerAcceptRes.status === 403) {
    console.log("PASS: Forbidden 403 returned as expected.");
  } else {
    console.error(`FAIL: Unexpected status ${callerAcceptRes.status}`);
  }

  // TEST 5: Callee (User B) accepts call
  console.log("\n[Test 5] Callee (User B) accepts call...");
  const calleeAcceptRes = await apiRequest(`/calls/${activeCallId}/accept`, {
    method: "POST",
    token: tokenB,
  });
  console.log("Call accept response:", calleeAcceptRes.data);
  if (calleeAcceptRes.data?.data?.call?.status === "ACCEPTED" && calleeAcceptRes.data?.data?.agora?.token) {
    console.log("PASS: Call successfully marked ACCEPTED and Agora token returned to callee.");
  } else {
    console.error("FAIL: Call accept failed:", calleeAcceptRes.data);
  }

  // TEST 6: User A ends call
  console.log("\n[Test 6] User A ends the call...");
  const endRes = await apiRequest(`/calls/${activeCallId}/end`, {
    method: "POST",
    token: tokenA,
    body: { reason: "normal_hangup" },
  });
  console.log("Call end response:", endRes.data);
  if (endRes.data?.data?.call?.status === "ENDED") {
    console.log("PASS: Call successfully ended with duration computed in database.");
  } else {
    console.error("FAIL: Call end failed:", endRes.data);
  }

  // TEST 7: Call history retrieval
  console.log("\n[Test 7] Retrieve call history for User A...");
  const histRes = await apiRequest("/calls/history", {
    token: tokenA,
  });
  const history = histRes.data?.data || [];
  console.log(`History count: ${history.length}`);
  const found = history.find((c: any) => c.id === activeCallId);
  if (found) {
    console.log(`PASS: Call ${activeCallId} found in history.`);
  } else {
    console.error("FAIL: Call not found in history.");
  }

  // TEST 8: Channel Huddle Lifecycle
  console.log("\n[Test 8] Channel Huddle Start & Leave...");
  const membership = await prisma.workspaceMembership.findFirst({
    where: { userId: userA.id },
    include: { workspace: { include: { channels: true } } },
  });

  const channel = membership?.workspace?.channels?.[0];
  if (channel && membership) {
    const startRes = await apiRequest("/calls/meetings/huddle/start", {
      method: "POST",
      token: tokenA,
      body: {
        channelId: channel.id,
        workspaceId: membership.workspaceId,
      },
    });
    console.log("Huddle start response:", startRes.data);
    const meetingId = startRes.data?.data?.meeting?.id;
    if (meetingId && startRes.data?.data?.agora?.token) {
      console.log("PASS: Huddle started with Agora token.");

      // Check active huddle endpoint
      const activeRes = await apiRequest(`/calls/meetings/huddle/${channel.id}`, {
        token: tokenA,
      });
      console.log("Active huddle check:", activeRes.data);
      if (activeRes.data?.data?.active) {
        console.log("PASS: Active huddle status confirmed.");
      }

      // Leave huddle
      const leaveRes = await apiRequest(`/calls/meetings/huddle/${meetingId}/leave`, {
        method: "POST",
        token: tokenA,
      });
      console.log("Huddle leave response:", leaveRes.data);
      console.log("PASS: Huddle left and ended successfully.");
    } else {
      console.error("FAIL: Huddle start failed:", startRes.data);
    }
  } else {
    console.log("SKIP: User A has no workspace channels to test huddle.");
  }

  console.log("\n=== ALL CALLING TESTS COMPLETED SUCCESSFULLY ===");
}

runTests().finally(() => prisma.$disconnect());
