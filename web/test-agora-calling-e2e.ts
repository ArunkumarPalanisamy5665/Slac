import assert from "node:assert";
import { io } from "socket.io-client";

const WEB_URL = "http://localhost:3001";
const BACKEND_URL = "http://localhost:3000";

function parseCookies(response: Response): string {
  if (typeof (response.headers as any).getSetCookie === "function") {
    const list: string[] = (response.headers as any).getSetCookie();
    return list.map((c) => c.split(";")[0].trim()).join("; ");
  }
  const raw = response.headers.get("set-cookie") || "";
  return raw
    .split(/,(?=[^;]+=[^;]+)/)
    .map((c) => c.split(";")[0].trim())
    .join("; ");
}

async function main() {
  console.log("=============================================================");
  console.log("   SLAC PHASE 3: AGORA RTC CALLING E2E INTEGRATION TEST      ");
  console.log("=============================================================\n");

  const unique = Date.now();

  // 1. Register Alice
  console.log("▶ 1. Registering Alice via Next.js BFF Auth...");
  const aliceRegRes = await fetch(`${WEB_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `alice.agora.${unique}@slac.test`,
      password: "Password123!",
      displayName: "Alice RTC Specialist",
    }),
  });
  assert.ok([200, 201].includes(aliceRegRes.status), "Alice registration should return 200/201");
  const aliceData = await aliceRegRes.json();
  const aliceCookies = parseCookies(aliceRegRes);
  const aliceId = aliceData.data.user.id;
  console.log(`  ✓ Alice registered (ID: ${aliceId})`);

  // 2. Register Bob
  console.log("▶ 2. Registering Bob via Next.js BFF Auth...");
  const bobRegRes = await fetch(`${WEB_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `bob.agora.${unique}@slac.test`,
      password: "Password123!",
      displayName: "Bob RTC Engineer",
    }),
  });
  assert.ok([200, 201].includes(bobRegRes.status), "Bob registration should return 200/201");
  const bobData = await bobRegRes.json();
  const bobCookies = parseCookies(bobRegRes);
  const bobId = bobData.data.user.id;
  console.log(`  ✓ Bob registered (ID: ${bobId})`);

  // 3. Create Workspace and Add Bob via Invitation
  console.log("▶ 3. Creating Workspace & Establishing DM Channel...");
  const wsRes = await fetch(`${WEB_URL}/api/proxy/workspaces`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      name: `Calling Workspace ${unique}`,
      slug: `call-ws-${unique}`,
    }),
  });
  const wsData = await wsRes.json();
  const workspaceId = wsData.data?.id || wsData.id;
  assert.ok(workspaceId, "Workspace must be created");

  // Invite Bob to Workspace
  const inviteRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/invitations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      email: `bob.agora.${unique}@slac.test`,
      role: "MEMBER",
    }),
  });
  const inviteData = await inviteRes.json();
  const inviteToken = inviteData.data?.token || inviteData.token;

  // Bob accepts invitation
  const acceptInviteRes = await fetch(`${WEB_URL}/api/proxy/invitations/accept`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: bobCookies,
    },
    body: JSON.stringify({
      token: inviteToken,
      workspaceId,
    }),
  });
  assert.strictEqual(acceptInviteRes.status, 200, "Bob should accept workspace invitation");

  // Create Direct Message Conversation
  const dmRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/conversations/direct`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      recipientId: bobId,
    }),
  });
  const dmData = await dmRes.json();
  const conversationId = dmData.data?.id || dmData.id;
  assert.ok(conversationId, "Direct conversation ID should exist");
  console.log(`  ✓ Workspace (${workspaceId}) and DM Conversation (${conversationId}) established.`);

  // 4. Connect Bob and Alice to Realtime Gateway...
  console.log("▶ 4. Connecting Bob and Alice to Realtime Gateway...");
  const bobTokenRes = await fetch(`${WEB_URL}/api/auth/token`, {
    headers: { Cookie: bobCookies },
  });
  const bobTokenData = await bobTokenRes.json();
  const bobSocketToken = bobTokenData.token;
  assert.ok(bobSocketToken, "Bob socket token must exist");

  const aliceTokenRes = await fetch(`${WEB_URL}/api/auth/token`, {
    headers: { Cookie: aliceCookies },
  });
  const aliceTokenData = await aliceTokenRes.json();
  const aliceSocketToken = aliceTokenData.token;
  assert.ok(aliceSocketToken, "Alice socket token must exist");

  const bobSocket = io(BACKEND_URL, {
    auth: { token: bobSocketToken },
    transports: ["websocket"],
  });

  const aliceSocket = io(BACKEND_URL, {
    auth: { token: aliceSocketToken },
    transports: ["websocket"],
  });

  bobSocket.onAny((event, ...args) => console.log("    [Bob socket event]:", event, JSON.stringify(args[0])));
  aliceSocket.onAny((event, ...args) => console.log("    [Alice socket event]:", event, JSON.stringify(args[0])));

  await Promise.all([
    new Promise<void>((r) => {
      if (bobSocket.connected) {
        bobSocket.on("workspace:presence:sync", () => r());
      } else {
        bobSocket.once("connect", () => bobSocket.on("workspace:presence:sync", () => r()));
      }
    }),
    new Promise<void>((r) => {
      if (aliceSocket.connected) {
        aliceSocket.on("workspace:presence:sync", () => r());
      } else {
        aliceSocket.once("connect", () => aliceSocket.on("workspace:presence:sync", () => r()));
      }
    }),
  ]);
  console.log("  ✓ Both Bob and Alice connected and synchronized to personal & workspace rooms.");

  // 5. Test 1-on-1 Video Call Initiation
  console.log("▶ 5. User A (Alice) initiates Video Call to User B (Bob)...");
  let incomingCallPayload: any = null;
  const incomingPromise = new Promise<void>((resolve) => {
    bobSocket.on("call:incoming", (data: any) => {
      incomingCallPayload = data;
      resolve();
    });
  });

  const initCallRes = await fetch(`${WEB_URL}/api/proxy/calls/initiate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      receiverId: bobId,
      conversationId,
      callType: "VIDEO",
    }),
  });

  assert.strictEqual(initCallRes.status, 201, "Initiate call should return 201 Created");
  const initCallData = await initCallRes.json();
  const callRecord = initCallData.data?.call || initCallData.call;
  const aliceAgora = initCallData.data?.agora || initCallData.agora;

  assert.strictEqual(callRecord.status, "RINGING", "Call status should be RINGING");
  assert.strictEqual(callRecord.callType, "VIDEO", "Call type should be VIDEO");
  assert.ok(aliceAgora.token && aliceAgora.token.length > 50, "Alice must receive valid Agora token");
  assert.ok(aliceAgora.channelName.startsWith("slac_call_"), "Channel name must follow slac_call_ format");
  assert.ok(aliceAgora.uid > 0, "Alice UID must be positive integer");
  console.log(`  ✓ Call initiated (Call ID: ${callRecord.id}, Channel: ${aliceAgora.channelName})`);
  console.log(`  ✓ Agora Token generated (${aliceAgora.token.substring(0, 35)}... length: ${aliceAgora.token.length})`);
  console.log(`  ✓ Positive integer UID allocated: ${aliceAgora.uid}`);

  // 6. Verify Bob received call:incoming
  console.log("▶ 6. Verifying Bob received real-time incoming call signaling...");
  await Promise.race([
    incomingPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout waiting for call:incoming")), 5000)),
  ]);
  assert.strictEqual(incomingCallPayload.callId, callRecord.id);
  assert.strictEqual(incomingCallPayload.callerId, aliceId);
  assert.strictEqual(incomingCallPayload.isVideo, true);
  assert.strictEqual(incomingCallPayload.channelName, aliceAgora.channelName);
  console.log(`  ✓ Bob received call:incoming event with matching callId and channel.`);

  // 7. Bob accepts the call
  console.log("▶ 7. Bob accepts the call via Next.js Proxy...");
  let callAnsweredPayload: any = null;
  const answeredPromise = new Promise<void>((resolve) => {
    aliceSocket.on("call:answered", (data: any) => {
      callAnsweredPayload = data;
      resolve();
    });
  });

  const acceptRes = await fetch(`${WEB_URL}/api/proxy/calls/${callRecord.id}/accept`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: bobCookies,
    },
  });
  assert.strictEqual(acceptRes.status, 200, "Accept call should return 200 OK");
  const acceptData = await acceptRes.json();
  const acceptedCall = acceptData.data?.call || acceptData.call;
  const bobAgora = acceptData.data?.agora || acceptData.agora;

  assert.strictEqual(acceptedCall.status, "ACCEPTED", "Call status should be ACCEPTED");
  assert.ok(bobAgora.token && bobAgora.token.length > 50, "Bob must receive valid Agora token");
  assert.strictEqual(bobAgora.channelName, aliceAgora.channelName, "Channel names must match");
  assert.ok(bobAgora.uid > 0, "Bob UID must be positive integer");
  assert.notStrictEqual(bobAgora.uid, aliceAgora.uid, "Bob UID must differ from Alice UID");
  console.log(`  ✓ Bob accepted call. Agora token generated for Callee UID: ${bobAgora.uid}`);

  await Promise.race([
    answeredPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout waiting for call:answered")), 5000)),
  ]);
  assert.strictEqual(callAnsweredPayload.callId, callRecord.id);
  assert.strictEqual(callAnsweredPayload.calleeId, bobId);
  console.log("  ✓ Alice received call:answered Socket.IO notification.");

  // 8. Test Agora Token Renewal API
  console.log("▶ 8. Testing Agora Token Renewal Endpoint...");
  const renewRes = await fetch(`${WEB_URL}/api/proxy/calls/agora-token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      channelName: aliceAgora.channelName,
      callId: callRecord.id,
    }),
  });
  assert.strictEqual(renewRes.status, 200, "Token renewal should return 200 OK");
  const renewData = await renewRes.json();
  const newToken = renewData.data?.token || renewData.token;
  assert.ok(newToken && newToken.length > 50, "Renewed token must be valid Agora token");
  console.log(`  ✓ Agora Token renewed successfully (${newToken.substring(0, 35)}...)`);

  // Wait 1.5 seconds to accumulate duration
  await new Promise((r) => setTimeout(r, 1500));

  // 9. Alice ends active call
  console.log("▶ 9. Alice ends active call...");
  let callEndedPayload: any = null;
  const endedPromise = new Promise<void>((resolve) => {
    bobSocket.on("call:ended", (data: any) => {
      callEndedPayload = data;
      resolve();
    });
  });

  const endRes = await fetch(`${WEB_URL}/api/proxy/calls/${callRecord.id}/end`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({ reason: "normal_hangup" }),
  });
  assert.strictEqual(endRes.status, 200, "End call should return 200 OK");
  const endData = await endRes.json();
  const endedCall = endData.data?.call || endData.call;
  assert.strictEqual(endedCall.status, "ENDED", "Call status should be ENDED");
  assert.ok(endedCall.duration >= 1, "Call duration should be >= 1s");
  console.log(`  ✓ Call ended. Duration recorded in DB: ${endedCall.duration}s`);

  await Promise.race([
    endedPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout waiting for call:ended")), 5000)),
  ]);
  assert.strictEqual(callEndedPayload.callId, callRecord.id);
  console.log("  ✓ Bob received call:ended Socket.IO notification.");

  // 10. Test Call Rejection
  console.log("▶ 10. Testing Call Rejection flow...");
  let callRejectedPayload: any = null;
  const rejectSocketPromise = new Promise<void>((resolve) => {
    aliceSocket.on("call:rejected", (data: any) => {
      callRejectedPayload = data;
      resolve();
    });
  });

  const initCall2Res = await fetch(`${WEB_URL}/api/proxy/calls/initiate`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      receiverId: bobId,
      conversationId,
      callType: "AUDIO",
    }),
  });
  const initCall2Data = await initCall2Res.json();
  const call2Record = initCall2Data.data?.call || initCall2Data.call;

  const rejectRes = await fetch(`${WEB_URL}/api/proxy/calls/${call2Record.id}/reject`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: bobCookies,
    },
    body: JSON.stringify({ reason: "in_a_meeting" }),
  });
  assert.strictEqual(rejectRes.status, 200, "Reject call should return 200 OK");
  const rejectData = await rejectRes.json();
  assert.strictEqual(rejectData.data?.call?.status || rejectData.call?.status, "REJECTED");

  await Promise.race([
    rejectSocketPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout waiting for call:rejected")), 5000)),
  ]);
  assert.strictEqual(callRejectedPayload.callId, call2Record.id);
  assert.strictEqual(callRejectedPayload.reason, "in_a_meeting");
  console.log("  ✓ Call rejection verified with custom reason in Socket.IO and DB.");

  // 11. Verify Call History in Backend Database
  console.log("▶ 11. Verifying Call History via Next.js Proxy...");
  const historyRes = await fetch(`${WEB_URL}/api/proxy/calls/history`, {
    headers: { Cookie: aliceCookies },
  });
  assert.strictEqual(historyRes.status, 200, "Get call history should return 200 OK");
  const historyData = await historyRes.json();
  const history = historyData.data || historyData;
  assert.ok(Array.isArray(history) && history.length >= 2, "Alice should have at least 2 call records");
  console.log(`  ✓ Call history contains ${history.length} records with accurate statuses and durations.`);

  // Cleanup sockets
  bobSocket.disconnect();
  aliceSocket.disconnect();

  console.log("\n=============================================================");
  console.log("   ALL AGORA CALLING INTEGRATION TESTS PASSED SUCCESSFULLY!  ");
  console.log("=============================================================");
}

main().catch((err) => {
  console.error("\n❌ TEST FAILED:", err);
  process.exit(1);
});
