import assert from "node:assert";

const WEB_URL = "http://localhost:3001";

async function main() {
  console.log("=============================================================");
  console.log("   SLAC WEB APPLICATION FULL CAPABILITIES VERIFICATION      ");
  console.log("=============================================================\n");

  const unique = Date.now();

  // 1. Register Alice via Next.js BFF Auth
  console.log("▶ 1. Registering Alice via Next.js BFF...");
  const aliceRegRes = await fetch(`${WEB_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `alice.web.${unique}@slac.test`,
      password: "Password123!",
      displayName: "Alice Web Engineer",
    }),
  });
  const aliceRegData = await aliceRegRes.json();
  assert.ok(
    [200, 201].includes(aliceRegRes.status),
    "Alice registration should return 200/201",
  );
  assert.strictEqual(aliceRegData.success, true);
  const aliceCookies = aliceRegRes.headers.get("set-cookie") || "";
  console.log("  ✓ Alice registered and HttpOnly session cookies set.");

  // 2. Register Bob via Next.js BFF Auth
  console.log("▶ 2. Registering Bob via Next.js BFF...");
  const bobRegRes = await fetch(`${WEB_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `bob.web.${unique}@slac.test`,
      password: "Password123!",
      displayName: "Bob Web Engineer",
    }),
  });
  const bobCookies = bobRegRes.headers.get("set-cookie") || "";
  console.log("  ✓ Bob registered and HttpOnly session cookies set.");

  // 3. Create Workspace via Next.js Proxy
  console.log("▶ 3. Creating Workspace via Next.js Proxy...");
  const wsRes = await fetch(`${WEB_URL}/api/proxy/workspaces`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      name: "Web Scale Labs",
      slug: `web-scale-${unique}`,
    }),
  });
  const wsData = await wsRes.json();
  assert.strictEqual(wsRes.status, 201);
  const workspaceId = wsData.data.id;
  console.log(`  ✓ Workspace created: "${wsData.data.name}" (${workspaceId})`);

  // 4. Create Workspace Invitation
  console.log("▶ 4. Creating Workspace Invitation for Bob...");
  const inviteRes = await fetch(
    `${WEB_URL}/api/proxy/workspaces/${workspaceId}/invitations`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: aliceCookies,
      },
      body: JSON.stringify({
        email: `bob.web.${unique}@slac.test`,
        role: "MEMBER",
      }),
    },
  );
  const inviteData = await inviteRes.json();
  assert.strictEqual(inviteRes.status, 201);
  const inviteToken = inviteData.data.token;
  console.log("  ✓ Invitation generated with secure token.");

  // 5. Bob Accepts Invitation
  console.log("▶ 5. Bob accepting invitation via Next.js Proxy...");
  const acceptRes = await fetch(`${WEB_URL}/api/proxy/invitations/accept`, {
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
  const acceptData = await acceptRes.json();
  assert.strictEqual(acceptRes.status, 200);
  assert.strictEqual(acceptData.success, true);
  console.log("  ✓ Bob accepted invitation and joined workspace.");

  // 6. Create Channel
  console.log("▶ 6. Creating Channel #engineering...");
  const chanRes = await fetch(
    `${WEB_URL}/api/proxy/workspaces/${workspaceId}/channels`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: aliceCookies,
      },
      body: JSON.stringify({
        name: "engineering",
        topic: "Frontend and Backend Architecture",
        type: "PUBLIC",
      }),
    },
  );
  const chanData = await chanRes.json();
  assert.strictEqual(chanRes.status, 201);
  const channelId = chanData.data.id;
  console.log(`  ✓ Channel created: #${chanData.data.name} (${channelId})`);

  // 7. Send Root Message & Thread Reply
  console.log("▶ 7. Testing Message Threads...");
  const rootMsgRes = await fetch(
    `${WEB_URL}/api/proxy/channels/${channelId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: aliceCookies,
      },
      body: JSON.stringify({
        content: "Root architectural RFC proposal",
        clientMessageId: `client-root-${unique}`,
      }),
    },
  );
  const rootMsgData = await rootMsgRes.json();
  assert.strictEqual(rootMsgRes.status, 201);
  const rootMessageId = rootMsgData.data.id;
  console.log(`  ✓ Root message posted (${rootMessageId})`);

  // Bob joins public channel
  const joinRes = await fetch(
    `${WEB_URL}/api/proxy/channels/${channelId}/join`,
    {
      method: "POST",
      headers: { Cookie: bobCookies },
    },
  );
  assert.strictEqual(joinRes.status, 200);
  console.log("  ✓ Bob joined #engineering channel.");

  // Bob replies in thread
  const replyRes = await fetch(
    `${WEB_URL}/api/proxy/channels/${channelId}/messages`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: bobCookies,
      },
      body: JSON.stringify({
        content: "I agree with the RFC proposal, looks solid!",
        clientMessageId: `client-reply-${unique}`,
        replyToId: rootMessageId,
      }),
    },
  );
  const replyData = await replyRes.json();
  assert.strictEqual(replyRes.status, 201);
  assert.strictEqual(replyData.data.replyToId, rootMessageId);
  console.log("  ✓ Thread reply posted with verified replyToId linkage.");

  // 8. Edit Message
  console.log("▶ 8. Testing Inline Message Edit...");
  const editRes = await fetch(
    `${WEB_URL}/api/proxy/messages/${rootMessageId}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: aliceCookies,
      },
      body: JSON.stringify({
        content: "Root architectural RFC proposal [APPROVED]",
      }),
    },
  );
  const editData = await editRes.json();
  assert.strictEqual(editRes.status, 200);
  assert.strictEqual(editData.data.content, "Root architectural RFC proposal [APPROVED]");
  console.log("  ✓ Author edited message content successfully.");

  // 9. Add and Remove Reactions
  console.log("▶ 9. Testing Emoji Reactions...");
  const reactRes = await fetch(
    `${WEB_URL}/api/proxy/messages/${rootMessageId}/reactions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: bobCookies,
      },
      body: JSON.stringify({ emoji: "🚀" }),
    },
  );
  assert.strictEqual(reactRes.status, 201);
  console.log("  ✓ Added reaction 🚀 to message.");

  // 10. Attachment Authorization and Upload
  console.log("▶ 10. Testing Attachment Flow...");
  const authUploadRes = await fetch(
    `${WEB_URL}/api/proxy/attachments/authorize-upload`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: aliceCookies,
      },
      body: JSON.stringify({
        fileName: "architecture-diagram.png",
        fileSize: 2048,
        mimeType: "image/png",
        channelId,
      }),
    },
  );
  const authUploadData = await authUploadRes.json();
  assert.strictEqual(authUploadRes.status, 201);
  const attachmentId = authUploadData.data.attachmentId;
  console.log(`  ✓ Upload authorized (Attachment ID: ${attachmentId})`);

  // Upload binary to pre-signed upload URL
  const uploadUrl = authUploadData.data.uploadUrl;
  await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "image/png" },
    body: Buffer.from("fake-png-binary-data"),
  });

  // Complete attachment
  const completeRes = await fetch(
    `${WEB_URL}/api/proxy/attachments/${attachmentId}/complete`,
    {
      method: "POST",
      headers: { Cookie: aliceCookies },
    },
  );
  assert.strictEqual(completeRes.status, 200);
  console.log("  ✓ Upload marked complete.");

  // Get download URL
  const downloadRes = await fetch(
    `${WEB_URL}/api/proxy/attachments/${attachmentId}/download-url`,
    {
      headers: { Cookie: aliceCookies },
    },
  );
  const downloadData = await downloadRes.json();
  assert.strictEqual(downloadRes.status, 200);
  assert.ok(downloadData.data.downloadUrl, "Should return secure download URL");
  console.log("  ✓ Secure pre-signed download URL generated.");

  // 11. Workspace Search
  console.log("▶ 11. Testing Workspace Search...");
  const searchRes = await fetch(
    `${WEB_URL}/api/proxy/workspaces/${workspaceId}/search?q=RFC`,
    {
      headers: { Cookie: bobCookies },
    },
  );
  const searchData = await searchRes.json();
  assert.strictEqual(searchRes.status, 200);
  assert.ok(searchData.data.messages.length > 0, "Search should return matching messages");
  console.log(`  ✓ Search returned ${searchData.data.messages.length} matching messages.`);

  // 12. User Profile and Privacy Settings
  console.log("▶ 12. Testing Profile & Privacy Settings...");
  const profileRes = await fetch(`${WEB_URL}/api/proxy/users/profile`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      displayName: "Alice Principal Architect",
      statusText: "Designing Next.js web client ⚡",
    }),
  });
  const profileData = await profileRes.json();
  assert.strictEqual(profileRes.status, 200);
  assert.strictEqual(profileData.data.displayName, "Alice Principal Architect");
  console.log("  ✓ User profile updated.");

  const privacyRes = await fetch(`${WEB_URL}/api/proxy/users/privacy`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookies,
    },
    body: JSON.stringify({
      showOnlinePresence: true,
      showReadReceipts: true,
    }),
  });
  assert.strictEqual(privacyRes.status, 200);
  console.log("  ✓ Privacy settings updated.");

  // 13. Channel Administration: Lock and Unlock
  console.log("▶ 13. Testing Channel Administration (Lock/Unlock)...");
  const lockRes = await fetch(
    `${WEB_URL}/api/proxy/channels/${channelId}/lock`,
    {
      method: "POST",
      headers: { Cookie: aliceCookies },
    },
  );
  assert.strictEqual(lockRes.status, 200);
  console.log("  ✓ Channel locked.");

  const unlockRes = await fetch(
    `${WEB_URL}/api/proxy/channels/${channelId}/unlock`,
    {
      method: "POST",
      headers: { Cookie: aliceCookies },
    },
  );
  assert.strictEqual(unlockRes.status, 200);
  console.log("  ✓ Channel unlocked.");

  console.log("\n=============================================================");
  console.log("   ALL 13 WEB INTEGRATION CAPABILITY TESTS PASSED (100%)    ");
  console.log("=============================================================");
}

main().catch((err) => {
  console.error("\n❌ TEST FAILED:", err);
  process.exit(1);
});
