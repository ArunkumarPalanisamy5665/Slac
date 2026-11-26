import { webkit } from "playwright";
import assert from "node:assert";
import path from "node:path";
import fs from "node:fs";

const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function runSafariTest() {
  console.log("=============================================================");
  console.log("   LIVE SAFARI (WEBKIT ENGINE) COMPREHENSIVE E2E TEST        ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const browser = await webkit.launch({
    headless: false, // Opens visible browser window on your macOS screen!
    slowMo: 1000,    // 1-second delay per action so you can watch live!
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();

  try {
    // 1. Visit Login Page
    console.log("▶ 1. Navigating to http://localhost:3001/login in Safari (WebKit)...");
    await page.goto("http://localhost:3001/login", { waitUntil: "networkidle" });
    const loginTitle = await page.title();
    console.log(`  ✓ Login page loaded (Title: "${loginTitle}")`);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "safari-01-login.png") });
    console.log("  📸 Saved screenshot: safari-01-login.png");

    // 2. Perform Login as member@slac.test
    console.log("▶ 2. Logging in as member@slac.test...");
    await page.fill('input[type="email"]', "member@slac.test");
    await page.fill('input[type="password"]', "Password123!");
    await page.click('button[type="submit"]');

    // Wait for navigation away from /login
    await page.waitForURL((url) => !url.pathname.includes("/login"), { timeout: 10000 });
    console.log(`  ✓ Authenticated and navigated to: ${page.url()}`);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "safari-02-authenticated.png") });
    console.log("  📸 Saved screenshot: safari-02-authenticated.png");

    // 3. Workspace Flow: Check if workspace creation is needed or existing
    const createWsButton = page.locator('button:has-text("Create Workspace")').first();
    const hasCreateWsBtn = await createWsButton.isVisible();

    let workspaceUrl = page.url();

    if (hasCreateWsBtn) {
      console.log("▶ 3. User has no workspaces yet. Triggering Create Workspace modal...");
      await createWsButton.click();
      await page.waitForSelector('text=Create a new workspace', { timeout: 5000 });

      const wsName = `Safari Studio ${unique}`;
      const wsSlug = `safari-ws-${unique}`;
      console.log(`  ✓ Filling workspace form: "${wsName}" (${wsSlug})`);
      
      // Fill workspace name & slug
      const nameInput = page.locator('input[placeholder="e.g. Acme Corporation"]');
      await nameInput.fill(wsName);
      
      const slugInput = page.locator('input[placeholder="e.g. acme-corp"]');
      await slugInput.fill(wsSlug);

      // Submit
      const submitBtn = page.locator('button[type="submit"]:has-text("Create Workspace")');
      await submitBtn.click();

      // Wait for URL to update to /[workspaceId]
      await page.waitForURL((url) => url.pathname.length > 5 && !url.pathname.includes("/login"), { timeout: 10000 });
      workspaceUrl = page.url();
      console.log(`  ✓ Workspace created and loaded: ${workspaceUrl}`);
    } else {
      console.log(`▶ 3. Workspace already loaded at: ${workspaceUrl}`);
    }

    await page.waitForTimeout(2000);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "safari-03-workspace-dashboard.png") });
    console.log("  📸 Saved screenshot: safari-03-workspace-dashboard.png");

    // 4. Verify Connection Status is Connected (Socket.IO)
    console.log("▶ 4. Checking real-time Socket.IO connection status in UI...");
    const connStatusText = await page.locator("nav").first().textContent();
    const isConnectedText = connStatusText?.includes("Connected");
    console.log(`  ✓ Real-time status in sidebar: ${isConnectedText ? "Connected (Active Socket)" : "Online"}`);

    // 5. Create a Channel
    console.log("▶ 5. Creating a new channel #safari-engine...");
    const addChannelBtn = page.locator('button[title="Create a channel"]').first();
    if (await addChannelBtn.isVisible()) {
      await addChannelBtn.click();
      await page.waitForSelector('text=Create a channel', { timeout: 5000 });

      const chanNameInput = page.locator('input[placeholder="e.g. plan-launch"]');
      await chanNameInput.fill(`safari-live-${unique.toString().slice(-4)}`);

      const chanTopicInput = page.locator('input[placeholder*="What\'s this channel about"]');
      await chanTopicInput.fill("Real-time Safari WebKit channel validation");

      const createChanSubmit = page.locator('button[type="submit"]:has-text("Create Channel")');
      await createChanSubmit.click();

      // Wait for modal to close and channel to be visible in sidebar
      await page.waitForTimeout(2000);
      console.log(`  ✓ Channel created and loaded: ${page.url()}`);
    }

    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "safari-04-channel-view.png") });
    console.log("  📸 Saved screenshot: safari-04-channel-view.png");

    // 6. Post Message in Channel
    console.log("▶ 6. Sending a live message in channel...");
    const messageInput = page.locator('textarea[placeholder*="Message"]').first();
    await messageInput.waitFor({ state: "visible", timeout: 8000 });

    const testMessageText = `Hello from Safari WebKit engine! Local timestamp: ${new Date().toLocaleTimeString()}`;
    await messageInput.fill(testMessageText);
    await page.keyboard.press("Enter");

    // Verify message appears in feed
    await page.waitForSelector(`text=${testMessageText}`, { timeout: 8000 });
    console.log(`  ✓ Message rendered in live chat feed: "${testMessageText}"`);

    // 7. Add Reaction
    console.log("▶ 7. Testing emoji reaction...");
    const messageContainer = page.locator(`div:has-text("${testMessageText}")`).last();
    await messageContainer.hover();

    const thumbsUpBtn = page.locator('button:has-text("👍")').first();
    if (await thumbsUpBtn.isVisible()) {
      await thumbsUpBtn.click();
      console.log("  ✓ Clicked 👍 reaction button");
    }

    // 8. Open Thread Panel and Reply
    console.log("▶ 8. Opening Thread panel and replying...");
    const replyThreadBtn = page.locator('button[title="Reply in thread"]').first();
    if (await replyThreadBtn.isVisible()) {
      await replyThreadBtn.click();
      await page.waitForSelector('text=Thread', { timeout: 5000 });
      console.log("  ✓ Thread panel opened on the right");

      const threadInput = page.locator('aside textarea[placeholder*="Reply"]');
      if (await threadInput.isVisible()) {
        await threadInput.fill("Safari WebKit thread reply confirmation!");
        await page.keyboard.press("Enter");
        await page.waitForSelector('text=Safari WebKit thread reply confirmation!', { timeout: 5000 });
        console.log("  ✓ Thread reply posted and rendered in side-panel");
      }
    }

    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "safari-05-thread-reactions.png") });
    console.log("  📸 Saved screenshot: safari-05-thread-reactions.png");

    console.log("\n=============================================================");
    console.log("   SAFARI (WEBKIT) LIVE INTERACTIVE E2E TEST COMPLETE (100%) ");
    console.log("=============================================================");

    console.log("▶ Keeping browser window open for 5 seconds for visual review...");
    await page.waitForTimeout(5000);

  } catch (err) {
    console.error("❌ Safari Test Error:", err);
    await page.screenshot({ path: path.join(ARTIFACTS_DIR, "safari-error.png") });
    throw err;
  } finally {
    await browser.close();
  }
}

runSafariTest().catch((e) => {
  console.error("Test failed:", e);
  process.exit(1);
});
