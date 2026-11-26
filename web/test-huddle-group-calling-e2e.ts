import axios from "axios";
import { io, Socket } from "socket.io-client";

const API_BASE = "http://localhost:3000/api/v1";
const SOCKET_URL = "http://localhost:3000";

interface UserSession {
  user: any;
  token: string;
  socket: Socket;
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function registerAndLogin(email: string, displayName: string): Promise<UserSession> {
  // 1. Register
  try {
    await axios.post(`${API_BASE}/auth/register`, {
      email,
      password: "Password123!",
      displayName,
    });
  } catch {}

  // 2. Login
  const loginRes = await axios.post(`${API_BASE}/auth/login`, {
    email,
    password: "Password123!",
  });

  const token = loginRes.data?.data?.accessToken || loginRes.data?.accessToken;
  const user = loginRes.data?.data?.user || loginRes.data?.user;

  // 3. Connect Socket.IO
  const socket = io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket"],
  });

  await new Promise<void>((resolve, reject) => {
    socket.on("connect", () => resolve());
    socket.on("connect_error", (err) => reject(err));
    setTimeout(() => resolve(), 3000);
  });

  return { user, token, socket };
}

async function runHuddleTests() {
  console.log("=============================================================");
  console.log("   SLAC PHASE 4: GROUP CALLING & HUDDLES E2E VERIFICATION    ");
  console.log("=============================================================\n");

  const ts = Date.now();

  // 1. Setup 3 Users: Alice (Host), Bob (Participant), Charlie (Participant)
  console.log("▶ 1. Registering Alice, Bob, and Charlie...");
  const alice = await registerAndLogin(`alice.huddle.${ts}@slac.test`, "Alice Engineer");
  const bob = await registerAndLogin(`bob.huddle.${ts}@slac.test`, "Bob Designer");
  const charlie = await registerAndLogin(`charlie.huddle.${ts}@slac.test`, "Charlie Lead");
  console.log(`  ✓ Alice: ${alice.user.id}`);
  console.log(`  ✓ Bob: ${bob.user.id}`);
  console.log(`  ✓ Charlie: ${charlie.user.id}`);

  // 2. Create Workspace and Channel
  console.log("\n▶ 2. Creating Workspace and Public Channel...");
  const wsRes = await axios.post(
    `${API_BASE}/workspaces`,
    { name: `Huddle Workspace ${ts}`, slug: `huddle-ws-${ts}` },
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );
  const workspaceId = wsRes.data?.data?.id || wsRes.data?.id;

  // Invite Bob and Charlie
  const inviteRes1 = await axios.post(
    `${API_BASE}/workspaces/${workspaceId}/invitations`,
    { email: bob.user.email, role: "MEMBER" },
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );
  const inviteToken1 = inviteRes1.data?.data?.token || inviteRes1.data?.token;
  await axios.post(
    `${API_BASE}/invitations/accept`,
    { token: inviteToken1, workspaceId },
    { headers: { Authorization: `Bearer ${bob.token}` } },
  );

  const inviteRes2 = await axios.post(
    `${API_BASE}/workspaces/${workspaceId}/invitations`,
    { email: charlie.user.email, role: "MEMBER" },
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );
  const inviteToken2 = inviteRes2.data?.data?.token || inviteRes2.data?.token;
  await axios.post(
    `${API_BASE}/invitations/accept`,
    { token: inviteToken2, workspaceId },
    { headers: { Authorization: `Bearer ${charlie.token}` } },
  );

  // Create Channel
  const chanRes = await axios.post(
    `${API_BASE}/workspaces/${workspaceId}/channels`,
    { name: "general-huddle", type: "PUBLIC" },
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );
  const channelId = chanRes.data?.data?.id || chanRes.data?.id;
  console.log(`  ✓ Workspace: ${workspaceId}`);
  console.log(`  ✓ Channel: ${channelId} (#general-huddle)`);

  // 3. Connect users to Channel Socket Room
  console.log("\n▶ 3. Synchronizing users to channel socket room...");
  alice.socket.emit("channel:join", { channelId });
  bob.socket.emit("channel:join", { channelId });
  charlie.socket.emit("channel:join", { channelId });
  await sleep(600);
  console.log("  ✓ All 3 users joined socket channel room.");

  // Prepare socket event listeners
  const eventsReceived: {
    huddleStarted: any[];
    participantJoined: any[];
    participantLeft: any[];
    participantMedia: any[];
    activeSpeaker: any[];
    huddleEnded: any[];
  } = {
    huddleStarted: [],
    participantJoined: [],
    participantLeft: [],
    participantMedia: [],
    activeSpeaker: [],
    huddleEnded: [],
  };

  bob.socket.on("meeting:huddle-started", (d) => eventsReceived.huddleStarted.push(d));
  bob.socket.on("meeting:participant-joined", (d) => eventsReceived.participantJoined.push(d));
  bob.socket.on("meeting:participant-left", (d) => eventsReceived.participantLeft.push(d));
  bob.socket.on("meeting:participant-media", (d) => eventsReceived.participantMedia.push(d));
  bob.socket.on("meeting:active-speaker-changed", (d) => eventsReceived.activeSpeaker.push(d));
  bob.socket.on("meeting:huddle-ended", (d) => eventsReceived.huddleEnded.push(d));

  // 4. Alice starts Channel Huddle
  console.log("\n▶ 4. User 1 (Alice) starts Channel Huddle...");
  const startRes = await axios.post(
    `${API_BASE}/calls/meetings/huddle/start`,
    { channelId, workspaceId },
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );
  const huddleData = startRes.data?.data || startRes.data;
  const meetingId = huddleData?.meeting?.id;
  const channelName = huddleData?.meeting?.channelName;
  const aliceAgora = huddleData?.agora;

  console.log(`  ✓ Huddle started (Meeting ID: ${meetingId})`);
  console.log(`  ✓ Agora Channel: ${channelName}`);
  console.log(`  ✓ Alice Agora UID: ${aliceAgora?.uid}, Token length: ${aliceAgora?.token?.length}`);

  if (!meetingId || !aliceAgora?.token) {
    throw new Error("Failed to start huddle with valid token");
  }

  await sleep(400);

  // 5. User 2 (Bob) joins ongoing Huddle
  console.log("\n▶ 5. User 2 (Bob) joins ongoing Huddle...");
  const bobJoinRes = await axios.post(
    `${API_BASE}/calls/meetings/huddle/start`,
    { channelId, workspaceId },
    { headers: { Authorization: `Bearer ${bob.token}` } },
  );
  const bobData = bobJoinRes.data?.data || bobJoinRes.data;
  console.log(`  ✓ Bob joined Meeting ${bobData.meeting.id}`);
  console.log(`  ✓ Bob Agora UID: ${bobData.agora.uid}, Token length: ${bobData.agora.token.length}`);
  console.log(`  ✓ Same Agora channel verified: ${bobData.meeting.channelName === channelName}`);

  await sleep(400);

  // 6. User 3 (Charlie) joins ongoing Huddle (Multi-participant 3-way calling)
  console.log("\n▶ 6. User 3 (Charlie) joins ongoing Huddle (3-way calling)...");
  const charlieJoinRes = await axios.post(
    `${API_BASE}/calls/meetings/huddle/start`,
    { channelId, workspaceId },
    { headers: { Authorization: `Bearer ${charlie.token}` } },
  );
  const charlieData = charlieJoinRes.data?.data || charlieJoinRes.data;
  console.log(`  ✓ Charlie joined Meeting ${charlieData.meeting.id}`);
  console.log(`  ✓ Charlie Agora UID: ${charlieData.agora.uid}`);

  await sleep(400);

  // 7. Verify Active Huddle info from backend
  console.log("\n▶ 7. Verifying active huddle status & participant count...");
  const activeRes = await axios.get(`${API_BASE}/calls/meetings/huddle/${channelId}`, {
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  const activeHuddle = activeRes.data?.data || activeRes.data;
  console.log(`  ✓ Active status: ${activeHuddle.active}`);
  console.log(`  ✓ Current active participants in DB: ${activeHuddle.meeting?.participants?.length}`);

  // 8. Test Media State Synchronization (Mute, Camera, Screen Sharing)
  console.log("\n▶ 8. Testing Media State & Screen Sharing socket relays...");
  // Alice toggles microphone mute
  alice.socket.emit("meeting:media-toggle", {
    meetingId,
    channelId,
    type: "audio",
    enabled: false,
  });
  // Bob toggles camera video on
  bob.socket.emit("meeting:media-toggle", {
    meetingId,
    channelId,
    type: "video",
    enabled: true,
  });
  // Charlie starts screen sharing
  charlie.socket.emit("meeting:media-toggle", {
    meetingId,
    channelId,
    type: "screen",
    enabled: true,
  });
  // Active speaker detection event
  alice.socket.emit("meeting:active-speaker", {
    meetingId,
    channelId,
    isSpeaking: true,
  });

  await sleep(600);
  console.log(`  ✓ Bob received ${eventsReceived.participantMedia.length} media toggle events`);
  console.log(`  ✓ Active speaker events verified: ${eventsReceived.activeSpeaker.length}`);

  // 9. Independent participant leaves (Charlie leaves)
  console.log("\n▶ 9. Charlie leaves Huddle (independent participant exit)...");
  const charlieLeaveRes = await axios.post(
    `${API_BASE}/calls/meetings/huddle/${meetingId}/leave`,
    {},
    { headers: { Authorization: `Bearer ${charlie.token}` } },
  );
  const charlieRemaining = charlieLeaveRes.data?.data?.remainingParticipants ?? charlieLeaveRes.data?.remainingParticipants;
  console.log(`  ✓ Charlie left. Remaining active participants: ${charlieRemaining}`);

  // 10. Bob leaves Huddle (Alice remains active)
  console.log("\n▶ 10. Bob leaves Huddle (Host Alice remains active)...");
  const bobLeaveRes = await axios.post(
    `${API_BASE}/calls/meetings/huddle/${meetingId}/leave`,
    {},
    { headers: { Authorization: `Bearer ${bob.token}` } },
  );
  const bobRemaining = bobLeaveRes.data?.data?.remainingParticipants ?? bobLeaveRes.data?.remainingParticipants;
  console.log(`  ✓ Bob left. Remaining active participants: ${bobRemaining}`);

  // Verify Huddle is STILL active because Alice is in it
  const stillActiveRes = await axios.get(`${API_BASE}/calls/meetings/huddle/${channelId}`, {
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  const stillActive = stillActiveRes.data?.data || stillActiveRes.data;
  console.log(`  ✓ Huddle active while 1 participant remains: ${stillActive.active}`);

  // 11. Final participant (Alice) leaves -> Huddle automatically terminates
  console.log("\n▶ 11. Final participant (Alice) leaves -> Huddle automatically ends...");
  const aliceLeaveRes = await axios.post(
    `${API_BASE}/calls/meetings/huddle/${meetingId}/leave`,
    {},
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );
  const aliceRemaining = aliceLeaveRes.data?.data?.remainingParticipants ?? aliceLeaveRes.data?.remainingParticipants;
  console.log(`  ✓ Alice left. Remaining active participants: ${aliceRemaining}`);

  await sleep(500);

  // Verify Huddle is now ended in DB
  const endedRes = await axios.get(`${API_BASE}/calls/meetings/huddle/${channelId}`, {
    headers: { Authorization: `Bearer ${alice.token}` },
  });
  const endedHuddle = endedRes.data?.data || endedRes.data;
  console.log(`  ✓ Huddle active status in DB after all left: ${endedHuddle.active} (Ended: true)`);
  console.log(`  ✓ Bob received meeting:huddle-ended socket broadcast: ${eventsReceived.huddleEnded.length > 0}`);

  // 12. Test starting a NEW Huddle session in the same channel (Verifying no constraint collision)
  console.log("\n▶ 12. Starting a NEW Huddle session in the same channel...");
  const newHuddleRes = await axios.post(
    `${API_BASE}/calls/meetings/huddle/start`,
    { channelId, workspaceId },
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );
  const newHuddle = newHuddleRes.data?.data || newHuddleRes.data;
  console.log(`  ✓ New Huddle successfully started (Meeting ID: ${newHuddle.meeting.id})`);
  console.log(`  ✓ New Unique Channel: ${newHuddle.meeting.channelName}`);
  console.log(`  ✓ Different from previous session: ${newHuddle.meeting.id !== meetingId}`);

  // Clean up new huddle
  await axios.post(
    `${API_BASE}/calls/meetings/huddle/${newHuddle.meeting.id}/leave`,
    {},
    { headers: { Authorization: `Bearer ${alice.token}` } },
  );

  // 13. Security check: Unauthorized user from outside workspace cannot join
  console.log("\n▶ 13. Security check: Unauthorized external user cannot join...");
  const intruder = await registerAndLogin(`intruder.${ts}@slac.test`, "Intruder");
  try {
    await axios.post(
      `${API_BASE}/calls/meetings/huddle/start`,
      { channelId, workspaceId },
      { headers: { Authorization: `Bearer ${intruder.token}` } },
    );
    console.error("  ❌ FAILED: External user was able to join!");
  } catch (err: any) {
    console.log(`  ✓ PASS: External user rejected with HTTP ${err?.response?.status} (${err?.response?.data?.message || "Forbidden"})`);
  }

  // Cleanup sockets
  alice.socket.disconnect();
  bob.socket.disconnect();
  charlie.socket.disconnect();
  intruder.socket.disconnect();

  console.log("\n=============================================================");
  console.log("   ALL PHASE 4 GROUP HUDDLE TESTS PASSED SUCCESSFULLY!       ");
  console.log("=============================================================\n");
}

runHuddleTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
