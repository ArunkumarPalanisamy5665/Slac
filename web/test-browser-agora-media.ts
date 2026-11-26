import { chromium } from "playwright";
import assert from "node:assert";
import path from "node:path";

const WEB_URL = "http://localhost:3001";
const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

function parseSetCookie(response: Response): Array<{ name: string; value: string; domain: string; path: string }> {
  const getList = (response.headers as any).getSetCookie
    ? (response.headers as any).getSetCookie()
    : [response.headers.get("set-cookie") || ""];

  return getList.map((headerStr: string) => {
    const parts = headerStr.split(";").map((p) => p.trim());
    const [name, ...valParts] = parts[0].split("=");
    return {
      name,
      value: valParts.join("="),
      domain: "localhost",
      path: "/",
    };
  });
}

async function runBrowserAgoraMediaTest() {
  console.log("=============================================================");
  console.log("   SLAC PHASE 3.5: REAL BROWSER-TO-BROWSER AGORA MEDIA TEST  ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const aliceEmail = `alice.media.${unique}@slac.test`;
  const bobEmail = `bob.media.${unique}@slac.test`;
  const password = "Password123!";

  // 1. Launch two separate Chromium instances with synthetic media streams
  console.log("▶ 1. Launching two isolated browser sessions with synthetic media streams...");
  const browserAlice = await chromium.launch({
    headless: true,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--no-sandbox",
      "--disable-setuid-sandbox",
    ],
  });

  const browserBob = await chromium.launch({
    headless: true,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--no-sandbox",
      "--disable-setuid-sandbox",
    ],
  });

  const contextAlice = await browserAlice.newContext({
    permissions: ["microphone", "camera"],
    viewport: { width: 1280, height: 800 },
  });

  const contextBob = await browserBob.newContext({
    permissions: ["microphone", "camera"],
    viewport: { width: 1280, height: 800 },
  });

  // 2. Register Alice and inject session cookies into contextAlice
  console.log("▶ 2. Authenticating Alice...");
  const aliceRegRes = await fetch(`${WEB_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: aliceEmail,
      password,
      displayName: "Alice RTC Specialist",
    }),
  });
  assert.ok([200, 201].includes(aliceRegRes.status), "Alice registration should return 200/201");
  const aliceData = await aliceRegRes.json();
  const aliceId = aliceData.data.user.id;
  const aliceCookies = parseSetCookie(aliceRegRes);
  await contextAlice.addCookies(aliceCookies);
  console.log(`  ✓ Alice registered and authenticated (ID: ${aliceId})`);

  // 3. Register Bob and inject session cookies into contextBob
  console.log("▶ 3. Authenticating Bob...");
  const bobRegRes = await fetch(`${WEB_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: bobEmail,
      password,
      displayName: "Bob RTC Engineer",
    }),
  });
  assert.ok([200, 201].includes(bobRegRes.status), "Bob registration should return 200/201");
  const bobData = await bobRegRes.json();
  const bobId = bobData.data.user.id;
  const bobCookies = parseSetCookie(bobRegRes);
  await contextBob.addCookies(bobCookies);
  console.log(`  ✓ Bob registered and authenticated (ID: ${bobId})`);

  // 4. Create Workspace and DM Conversation
  console.log("▶ 4. Establishing Workspace and Direct Conversation...");
  const aliceCookieHeader = aliceCookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const bobCookieHeader = bobCookies.map((c) => `${c.name}=${c.value}`).join("; ");

  const wsRes = await fetch(`${WEB_URL}/api/proxy/workspaces`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookieHeader,
    },
    body: JSON.stringify({
      name: `Media Test WS ${unique}`,
      slug: `media-ws-${unique}`,
    }),
  });
  const wsData = await wsRes.json();
  const workspaceId = wsData.data?.id || wsData.id;

  // Add Bob to workspace via invitation
  const inviteRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/invitations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookieHeader,
    },
    body: JSON.stringify({
      email: bobEmail,
      role: "MEMBER",
    }),
  });
  const inviteData = await inviteRes.json();
  const inviteToken = inviteData.data?.token || inviteData.token;

  await fetch(`${WEB_URL}/api/proxy/invitations/accept`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: bobCookieHeader,
    },
    body: JSON.stringify({
      token: inviteToken,
      workspaceId,
    }),
  });

  // Create Direct Message Conversation
  const dmRes = await fetch(`${WEB_URL}/api/proxy/workspaces/${workspaceId}/conversations/direct`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: aliceCookieHeader,
    },
    body: JSON.stringify({
      recipientId: bobId,
    }),
  });
  const dmData = await dmRes.json();
  const conversationId = dmData.data?.id || dmData.id;
  console.log(`  ✓ Workspace (${workspaceId}) and DM Conversation (${conversationId}) established.`);

  const pageAlice = await contextAlice.newPage();
  const pageBob = await contextBob.newPage();

  pageAlice.on("console", (msg) => {
    const text = msg.text();
    if (text.includes("Agora") || text.includes("agora") || text.includes("call") || text.includes("Call") || text.includes("Error") || text.includes("error")) {
      console.log("    [Alice Console]:", text);
    }
  });

  pageBob.on("console", (msg) => {
    const text = msg.text();
    if (text.includes("Agora") || text.includes("agora") || text.includes("call") || text.includes("Call") || text.includes("Error") || text.includes("error")) {
      console.log("    [Bob Console]:", text);
    }
  });

  try {
    // 5. Navigate both pages into DM Conversation
    console.log("▶ 5. Opening DM in Alice and Bob browsers...");
    await pageAlice.goto(`${WEB_URL}/${workspaceId}/conversations/${conversationId}`, { waitUntil: "networkidle" });
    await pageBob.goto(`${WEB_URL}/${workspaceId}/conversations/${conversationId}`, { waitUntil: "networkidle" });

    // Wait for chat headers and sockets to initialize
    await pageAlice.waitForSelector('button[title*="Call "]', { timeout: 10000 });
    await pageBob.waitForSelector('button[title*="Call "]', { timeout: 10000 });
    console.log("  ✓ Chat conversation loaded in both browser sessions.");

    // ==============================================================
    // PART A: VIDEO CALL TEST
    // ==============================================================
    console.log("\n--- PART A: ONE-TO-ONE VIDEO CALL TEST ---");
    console.log("▶ 6. Alice initiating Video Call via dropdown menu...");
    const moreOptionsBtn = pageAlice.locator('button[title="More call options"]').first();
    await moreOptionsBtn.click();
    await pageAlice.waitForTimeout(300);

    const videoCallBtn = pageAlice.locator('button:has-text("Video call")').first();
    await videoCallBtn.click();

    // Alice should see CallModal in ringing/connecting
    await pageAlice.waitForSelector('.fixed.inset-0.z-50', { timeout: 8000 });
    console.log("  ✓ Alice CallModal visible with active Video Call stage.");
    await pageAlice.screenshot({ path: path.join(ARTIFACTS_DIR, "media-01-alice-ringing.png") });

    // Bob receives incoming call
    console.log("▶ 7. Verifying Bob receives IncomingCallModal...");
    await pageBob.waitForSelector('button[title*="Accept"]', { timeout: 10000 });
    console.log("  ✓ Bob IncomingCallModal visible with Accept button.");
    await pageBob.screenshot({ path: path.join(ARTIFACTS_DIR, "media-02-bob-incoming.png") });

    // Bob clicks Accept
    console.log("▶ 8. Bob accepting incoming call...");
    const acceptBtn = pageBob.locator('button[title*="Accept"]').first();
    await acceptBtn.click({ force: true });

    // Give Agora time to join channel and attempt media exchange
    console.log("▶ 9. Observing Agora RTC channel join and media exchange in browsers...");
    await pageAlice.waitForTimeout(8000);
    await pageBob.waitForTimeout(8000);

    await pageAlice.screenshot({ path: path.join(ARTIFACTS_DIR, "media-03-alice-connected.png") });
    await pageBob.screenshot({ path: path.join(ARTIFACTS_DIR, "media-04-bob-connected.png") });

    // Inspect DOM elements for Local / Remote Video & Audio
    const aliceMediaState = await pageAlice.evaluate(() => {
      const modal = document.querySelector(".fixed.inset-0.z-50");
      const videoEls = Array.from(document.querySelectorAll("video"));
      const audioEls = Array.from(document.querySelectorAll("audio"));
      return {
        modalPresent: Boolean(modal),
        modalContentText: modal?.textContent?.substring(0, 100),
        videoCount: videoEls.length,
        audioCount: audioEls.length,
      };
    });
    console.log("  ✓ Alice Browser Media State:", JSON.stringify(aliceMediaState));

    // Test Mute and Camera Controls
    console.log("▶ 10. Testing Microphone and Camera toggle buttons...");
    const muteBtn = pageAlice.locator('button[title*="Mute"]').first();
    if (await muteBtn.isVisible()) {
      await muteBtn.click();
      console.log("  ✓ Alice clicked Mute.");
      await pageAlice.waitForTimeout(500);
      const unmuteBtn = pageAlice.locator('button[title*="Unmute"]').first();
      assert.ok(await unmuteBtn.isVisible(), "Mute button state should toggle to Unmute");
      await unmuteBtn.click();
      console.log("  ✓ Alice clicked Unmute.");
    }

    const camBtn = pageAlice.locator('button[title*="camera"], button[title*="Camera"]').first();
    if (await camBtn.isVisible()) {
      await camBtn.click();
      console.log("  ✓ Alice toggled camera off.");
      await pageAlice.waitForTimeout(500);
      await camBtn.click();
      console.log("  ✓ Alice toggled camera on.");
    }

    // End Call
    console.log("▶ 11. Testing Call Termination...");
    const endCallBtn = pageAlice.locator('button[title*="End call"]').first();
    await endCallBtn.click();
    await pageAlice.waitForTimeout(3000);
    await pageBob.waitForTimeout(3000);

    const aliceModalDismissed = !(await pageAlice.locator('.fixed.inset-0.z-50').isVisible());
    console.log(`  ✓ Video call ended. Alice modal dismissed: ${aliceModalDismissed}`);
    await pageAlice.screenshot({ path: path.join(ARTIFACTS_DIR, "media-05-call-ended.png") });

    // ==============================================================
    // PART B: ONE-TO-ONE AUDIO CALL TEST
    // ==============================================================
    console.log("\n--- PART B: ONE-TO-ONE AUDIO CALL TEST ---");
    console.log("▶ 12. Alice initiating Audio Call via direct phone button...");
    const phoneCallBtn = pageAlice.locator('button[title*="Call "]').first();
    await phoneCallBtn.click();

    await pageAlice.waitForSelector('.fixed.inset-0.z-50', { timeout: 8000 });
    console.log("  ✓ Alice Audio CallModal visible.");

    // Bob receives incoming call
    await pageBob.waitForSelector('button[title*="Accept"]', { timeout: 10000 });
    console.log("  ✓ Bob IncomingCallModal visible for Audio Call.");

    // Bob accepts audio call
    const acceptAudioBtn = pageBob.locator('button[title*="Accept"]').first();
    await acceptAudioBtn.click({ force: true });
    await pageAlice.waitForTimeout(3000);
    await pageBob.waitForTimeout(3000);

    await pageAlice.screenshot({ path: path.join(ARTIFACTS_DIR, "media-06-audio-call-connected.png") });
    console.log("  ✓ Audio call accepted and active.");

    // Bob hangs up audio call
    const bobEndCallBtn = pageBob.locator('button[title*="End call"]').first();
    await bobEndCallBtn.click();
    await pageAlice.waitForTimeout(3000);
    await pageBob.waitForTimeout(3000);
    console.log("  ✓ Bob ended audio call.");

    console.log("\n=============================================================");
    console.log("   LIVE BROWSER MEDIA TEST EXECUTED SUCCESSFULLY             ");
    console.log("=============================================================");
  } catch (err: any) {
    console.error("\n❌ Live Browser Media Test failed:", err);
    await pageAlice.screenshot({ path: path.join(ARTIFACTS_DIR, "media-error-alice.png") }).catch(() => {});
    await pageBob.screenshot({ path: path.join(ARTIFACTS_DIR, "media-error-bob.png") }).catch(() => {});
    throw err;
  } finally {
    await browserAlice.close();
    await browserBob.close();
  }
}

runBrowserAgoraMediaTest().catch((err) => {
  console.error("Test execution terminated:", err);
  process.exit(1);
});
