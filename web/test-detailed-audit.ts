import assert from "node:assert";

const WEB_URL = "http://localhost:3001";

async function main() {
  console.log("=============================================================");
  console.log("   SLAC WEB AUDIT: DEEP VERIFICATION OF TARGET GAPS          ");
  console.log("=============================================================\n");

  const unique = Date.now();

  // Helper to extract cookie
  function getCookie(res: Response): string {
    return res.headers.get("set-cookie") || "";
  }

  // 1. Setup 3 Users: Alice (Owner), Bob (Member), Charlie (Guest)
  console.log("▶ Phase 1: User Onboarding via Web BFF...");
  const users = [
    { name: "Alice", email: `alice.audit.${unique}@slac.test`, role: "OWNER" },
    { name: "Bob", email: `bob.audit.${unique}@slac.test`, role: "MEMBER" },
    { name: "Charlie", email: `charlie.audit.${unique}@slac.test`, role: "GUEST" },
  ];

  const sessions: Record<string, { cookie: string; id: string; email: string }> = {};

  for (const u of users) {
    const regRes = await fetch(`${WEB_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: u.email,
        password: "Password123!",
        displayName: `${u.name} Auditor`,
      }),
    });
    assert.ok([200, 201].includes(regRes.status), `Failed to register ${u.name}`);
    const _regData = await regRes.json();
    const cookie = getCookie(regRes);

    const meRes = await fetch(`${WEB_URL}/api/auth/me`, {
      headers: { Cookie: cookie },
    });
    const meData = await meRes.json();
    sessions[u.name] = {
      cookie,
      id: meData.data.id,
      email: u.email,
    };
    console.log(`  ✓ ${u.name} registered: ID ${sessions[u.name].id}`);
  }

  // 2. Alice creates workspace
  console.log("\n▶ Phase 2: Workspace Creation & Membership Setup...");
  const wsRes = await fetch(`${WEB_URL}/api/proxy/workspaces`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      name: `Audit Workspace ${unique}`,
      slug: `audit-ws-${unique}`,
    }),
  });
  const wsData = await wsRes.json();
  assert.strictEqual(wsRes.status, 201);
  const workspaceId = wsData.data.id;
  console.log(`  ✓ Workspace created: ${workspaceId}`);

  // Alice invites Bob (MEMBER) and Charlie (GUEST)
  for (const guest of ["Bob", "Charlie"] as const) {
    const invRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/invitations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: sessions.Alice.cookie,
      },
      body: JSON.stringify({
        email: sessions[guest].email,
        role: guest === "Charlie" ? "GUEST" : "MEMBER",
      }),
    });
    assert.strictEqual(invRes.status, 201);
    const invData = await invRes.json();

    const acceptRes = await fetch(`${WEB_URL}/api/proxy/invitations/accept`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: sessions[guest].cookie,
      },
      body: JSON.stringify({
        token: invData.data.token,
        workspaceId,
      }),
    });
    assert.strictEqual(acceptRes.status, 200);
    console.log(`  ✓ ${guest} accepted invitation as ${guest === "Charlie" ? "GUEST" : "MEMBER"}`);
  }

  // 3. Verification of Group DMs
  console.log("\n▶ Phase 3: Group DM Creation & Communication...");
  const groupDmRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/conversations/group`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      memberIds: [sessions.Bob.id, sessions.Charlie.id],
      name: "Tri-Party Steering Committee",
    }),
  });
  const groupDmData = await groupDmRes.json();
  assert.strictEqual(groupDmRes.status, 201, `Group DM creation failed: ${JSON.stringify(groupDmData)}`);
  const groupConvId = groupDmData.data.id;
  assert.strictEqual(groupDmData.data.type, "GROUP");
  console.log(`  ✓ Group DM created: "${groupDmData.data.name}" (ID: ${groupConvId})`);

  // Alice sends message to Group DM
  const groupMsgRes = await fetch(`${WEB_URL}/api/proxy/conversations/${groupConvId}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      content: "Hello Steering Committee!",
      clientMessageId: `grp-msg-${unique}-1`,
    }),
  });
  assert.strictEqual(groupMsgRes.status, 201);
  const groupMsgData = await groupMsgRes.json();
  console.log(`  ✓ Alice sent message to Group DM: "${groupMsgData.data.content}"`);

  // Bob reads messages in Group DM
  const bobGroupMsgsRes = await fetch(`${WEB_URL}/api/proxy/conversations/${groupConvId}/messages`, {
    headers: { Cookie: sessions.Bob.cookie },
  });
  assert.strictEqual(bobGroupMsgsRes.status, 200);
  const bobGroupMsgsData = await bobGroupMsgsRes.json();
  assert.ok(bobGroupMsgsData.data.some((m: any) => m.id === groupMsgData.data.id));
  console.log(`  ✓ Bob successfully fetched Group DM message stream (${bobGroupMsgsData.data.length} messages)`);

  // 4. Verification of Read State & Receipts
  console.log("\n▶ Phase 4: Read Receipts & Read State Verification...");
  // Bob marks conversation read up to groupMsgData.data.id
  const bobReadRes = await fetch(`${WEB_URL}/api/proxy/conversations/${groupConvId}/read`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Bob.cookie,
    },
    body: JSON.stringify({
      messageId: groupMsgData.data.id,
    }),
  });
  assert.strictEqual(bobReadRes.status, 200);
  console.log(`  ✓ Bob marked conversation read receipt at message ${groupMsgData.data.id}`);

  // 5. Verification of Notification Behavior & Preferences
  console.log("\n▶ Phase 5: Notification Behavior & Preferences...");
  // Query notifications for Charlie
  const notifRes = await fetch(`${WEB_URL}/api/proxy/notifications`, {
    headers: { Cookie: sessions.Charlie.cookie },
  });
  assert.strictEqual(notifRes.status, 200);
  const notifData = await notifRes.json();
  console.log(`  ✓ Charlie listed notifications (count: ${notifData.data?.length || 0})`);

  // Charlie updates notification preferences
  const updatePrefRes = await fetch(`${WEB_URL}/api/proxy/notifications/preferences`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Charlie.cookie,
    },
    body: JSON.stringify({
      enableEmail: false,
      enablePush: true,
      dndEnabled: false,
    }),
  });
  assert.strictEqual(updatePrefRes.status, 200);
  console.log("  ✓ Charlie updated notification preferences (enablePush: true, enableEmail: false)");

  // Charlie marks all notifications read
  const markAllReadRes = await fetch(`${WEB_URL}/api/proxy/notifications/read-all`, {
    method: "PATCH",
    headers: { Cookie: sessions.Charlie.cookie },
  });
  assert.strictEqual(markAllReadRes.status, 200);
  console.log("  ✓ Charlie marked all notifications read");

  // 6. Verification of Channel Archive / Unarchive Lifecycle
  console.log("\n▶ Phase 6: Channel Archive & Unarchive Lifecycle...");
  // Alice creates a dedicated test channel
  const chRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/channels`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      name: `lifecycle-ch-${unique}`,
      topic: "Archive lifecycle testing",
      isPrivate: false,
    }),
  });
  assert.strictEqual(chRes.status, 201);
  const chData = await chRes.json();
  const testChannelId = chData.data.id;
  console.log(`  ✓ Test channel created: #${chData.data.name} (${testChannelId})`);

  // Alice posts normal message
  const preArchiveMsgRes = await fetch(`${WEB_URL}/api/proxy/channels/${testChannelId}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      content: "Message before archive",
      clientMessageId: `ch-msg-${unique}-pre`,
    }),
  });
  assert.strictEqual(preArchiveMsgRes.status, 201);
  const preArchiveMsg = await preArchiveMsgRes.json();
  console.log(`  ✓ Message posted to active channel: "${preArchiveMsg.data.content}"`);

  // Alice archives channel
  const archiveRes = await fetch(`${WEB_URL}/api/proxy/channels/${testChannelId}/archive`, {
    method: "POST",
    headers: { Cookie: sessions.Alice.cookie },
  });
  assert.strictEqual(archiveRes.status, 200);
  console.log("  ✓ Channel archived by Admin");

  // Verify sending message to archived channel is blocked
  const blockedMsgRes = await fetch(`${WEB_URL}/api/proxy/channels/${testChannelId}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      content: "This message should be rejected because channel is archived",
      clientMessageId: `ch-msg-${unique}-blocked`,
    }),
  });
  assert.ok(
    [400, 403].includes(blockedMsgRes.status),
    `Sending message to archived channel must return 400 or 403, got ${blockedMsgRes.status}`
  );
  const blockedMsgData = await blockedMsgRes.json();
  console.log(`  ✓ Posting to archived channel blocked as expected (HTTP ${blockedMsgRes.status}: ${blockedMsgData.message || blockedMsgData.error?.message})`);

  // Alice unarchives channel
  const unarchiveRes = await fetch(`${WEB_URL}/api/proxy/channels/${testChannelId}/unarchive`, {
    method: "POST",
    headers: { Cookie: sessions.Alice.cookie },
  });
  assert.strictEqual(unarchiveRes.status, 200);
  console.log("  ✓ Channel unarchived by Admin");

  // Post message to unarchived channel succeeds
  const postUnarchiveMsgRes = await fetch(`${WEB_URL}/api/proxy/channels/${testChannelId}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      content: "Message after unarchiving",
      clientMessageId: `ch-msg-${unique}-post`,
    }),
  });
  assert.strictEqual(postUnarchiveMsgRes.status, 201);
  console.log("  ✓ Message posting successfully restored after unarchive");

  // 7. Verification of Message & Channel Deletion
  console.log("\n▶ Phase 7: Message & Channel Deletion...");
  // Soft-delete message
  const msgToDeleteId = preArchiveMsg.data.id;
  const delMsgRes = await fetch(`${WEB_URL}/api/proxy/messages/${msgToDeleteId}`, {
    method: "DELETE",
    headers: { Cookie: sessions.Alice.cookie },
  });
  assert.strictEqual(delMsgRes.status, 200);
  console.log(`  ✓ Message ${msgToDeleteId} deleted successfully`);

  // Soft-delete channel
  const delChRes = await fetch(`${WEB_URL}/api/proxy/channels/${testChannelId}`, {
    method: "DELETE",
    headers: { Cookie: sessions.Alice.cookie },
  });
  assert.strictEqual(delChRes.status, 200);
  console.log(`  ✓ Channel ${testChannelId} deleted successfully`);

  // Subsequent fetch of channel returns 404
  const getDelChRes = await fetch(`${WEB_URL}/api/proxy/channels/${testChannelId}`, {
    headers: { Cookie: sessions.Alice.cookie },
  });
  assert.strictEqual(getDelChRes.status, 404, "Deleted channel must return 404");
  console.log("  ✓ Deleted channel confirms HTTP 404 Not Found on subsequent fetch");

  // 8. Verification of Role-Based Permissions
  console.log("\n▶ Phase 8: Role-Based Permissions Enforcement...");
  // Create another channel for permission testing
  const permChRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/channels`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      name: `perm-test-${unique}`,
      topic: "Role permission testing",
      isPrivate: false,
    }),
  });
  const permChData = await permChRes.json();
  const permChId = permChData.data.id;

  // Charlie (GUEST) attempts to archive channel -> Expected 403 Forbidden
  const guestArchiveRes = await fetch(`${WEB_URL}/api/proxy/channels/${permChId}/archive`, {
    method: "POST",
    headers: { Cookie: sessions.Charlie.cookie },
  });
  assert.strictEqual(guestArchiveRes.status, 403, "Guest must be forbidden from archiving channels");
  console.log("  ✓ Guest archiving channel correctly rejected with HTTP 403 Forbidden");

  // Charlie (GUEST) attempts to invite someone to workspace -> Expected 403 Forbidden
  const guestInviteRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/invitations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Charlie.cookie,
    },
    body: JSON.stringify({
      email: `someone.${unique}@test.com`,
      role: "MEMBER",
    }),
  });
  assert.strictEqual(guestInviteRes.status, 403, "Guest must be forbidden from creating invitations");
  console.log("  ✓ Guest creating workspace invitation correctly rejected with HTTP 403 Forbidden");

  // Alice promotes Bob from MEMBER to ADMIN
  const promoteBobRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/members/${sessions.Bob.id}/role`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({ role: "ADMIN" }),
  });
  assert.strictEqual(promoteBobRes.status, 200);
  console.log("  ✓ Alice promoted Bob to ADMIN");

  // Bob (now ADMIN) archives channel -> Succeeded
  const adminArchiveRes = await fetch(`${WEB_URL}/api/proxy/channels/${permChId}/archive`, {
    method: "POST",
    headers: { Cookie: sessions.Bob.cookie },
  });
  assert.strictEqual(adminArchiveRes.status, 200, "Promoted Admin should be permitted to archive channel");
  console.log("  ✓ Newly promoted Admin Bob successfully archived channel");

  // 9. Full Binary Attachment Flow (S3 Put, Complete, Download, Verify Bytes)
  console.log("\n▶ Phase 9: Real Binary Attachment Lifecycle (S3 PUT -> Verify -> Download)...");
  // Unarchive permChId first
  await fetch(`${WEB_URL}/api/proxy/channels/${permChId}/unarchive`, {
    method: "POST",
    headers: { Cookie: sessions.Alice.cookie },
  });

  // 1. Authorize Upload
  const testPayload = Buffer.from("SLAC_VERIFIED_BINARY_FILE_PAYLOAD_" + unique.toString());
  const authUpRes = await fetch(`${WEB_URL}/api/proxy/attachments/authorize-upload`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      fileName: `test-binary-${unique}.txt`,
      fileSize: testPayload.length,
      mimeType: "text/plain",
      channelId: permChId,
    }),
  });
  assert.strictEqual(authUpRes.status, 201);
  const authUpData = await authUpRes.json();
  const { attachmentId, uploadUrl } = authUpData.data;
  assert.ok(attachmentId && uploadUrl, "Attachment authorization must provide attachmentId and uploadUrl");
  console.log(`  ✓ Pre-signed S3 upload authorized: ${attachmentId}`);

  // 2. Direct Binary PUT to Storage Upload URL
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": "text/plain",
    },
    body: testPayload,
  });
  assert.strictEqual(putRes.status, 200, `Direct binary upload to storage returned HTTP ${putRes.status}`);
  console.log(`  ✓ Binary payload of ${testPayload.length} bytes successfully PUT directly to storage`);

  // 3. Complete Upload Verification
  const completeRes = await fetch(`${WEB_URL}/api/proxy/attachments/${attachmentId}/complete`, {
    method: "POST",
    headers: { Cookie: sessions.Alice.cookie },
  });
  assert.strictEqual(completeRes.status, 200);
  const completeData = await completeRes.json();
  assert.strictEqual(completeData.data.status, "READY");
  console.log(`  ✓ Attachment confirmed READY by storage verification`);

  // 4. Secure Download URL & Content Integrity Check
  const downloadUrlRes = await fetch(`${WEB_URL}/api/proxy/attachments/${attachmentId}/download-url`, {
    headers: { Cookie: sessions.Alice.cookie },
  });
  assert.strictEqual(downloadUrlRes.status, 200);
  const downloadUrlData = await downloadUrlRes.json();
  const secureDownloadUrl = downloadUrlData.data.downloadUrl;
  assert.ok(secureDownloadUrl, "Must return downloadUrl");

  // Fetch the actual downloaded bytes
  const downloadedRes = await fetch(secureDownloadUrl);
  assert.strictEqual(downloadedRes.status, 200);
  const downloadedText = await downloadedRes.text();
  assert.strictEqual(downloadedText, testPayload.toString(), "Downloaded content must match exactly what was uploaded");
  console.log(`  ✓ Downloaded file content verified matching byte-for-byte: "${downloadedText.slice(0, 35)}..."`);

  // 5. Post Message with Attachment Linkage
  const msgWithAttachRes = await fetch(`${WEB_URL}/api/proxy/channels/${permChId}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: sessions.Alice.cookie,
    },
    body: JSON.stringify({
      content: "Here is the verified test artifact:",
      attachmentIds: [attachmentId],
      clientMessageId: `attach-msg-${unique}`,
    }),
  });
  assert.strictEqual(msgWithAttachRes.status, 201);
  const msgWithAttachData = await msgWithAttachRes.json();
  assert.ok(msgWithAttachData.data.attachments && msgWithAttachData.data.attachments.length === 1);
  assert.strictEqual(msgWithAttachData.data.attachments[0].id, attachmentId);
  console.log(`  ✓ Message created with linked attachment: [${msgWithAttachData.data.attachments[0].fileName}]`);

  console.log("\n=============================================================");
  console.log("   ALL TARGET VERIFICATION AUDIT TESTS PASSED (100%)         ");
  console.log("=============================================================");
}

main().catch((err) => {
  console.error("\n❌ Verification Failed:", err);
  process.exit(1);
});
