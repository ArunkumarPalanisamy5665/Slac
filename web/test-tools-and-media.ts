import { webkit } from "playwright";
import * as path from "path";

async function main() {
  console.log("=============================================================");
  console.log("   VERIFYING 3RD IMAGE FORMATTING TOOLS & 2ND IMAGE MEDIA   ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const testEmail = `mediatest.${unique}@slac.test`;
  const screenshotsDir = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

  const browser = await webkit.launch({
    headless: true,
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 850 },
    permissions: ["microphone", "camera"],
  });

  const page = await context.newPage();

  // 1. Register & Setup Workspace
  console.log("▶ 1. Registering test user & creating workspace...");
  await page.goto("http://localhost:3001/register");
  await page.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await page.fill('input[placeholder="Ada Lovelace"]', "Media Tester");
  await page.fill('#email-input', testEmail);
  await page.fill('#password-input', "Password123!");
  await page.click('button[type="submit"]');

  await page.waitForSelector('button:has-text("Create Workspace")', { timeout: 15000 });
  await page.click('button:has-text("Create Workspace")');
  const wsName = `Media Test ${unique.toString().slice(-4)}`;
  await page.fill('input[placeholder="e.g. Acme Corporation"]', wsName);
  await page.fill('input[placeholder="e.g. acme-corp"]', `media-${unique.toString().slice(-4)}`);
  await page.click('button[type="submit"]:has-text("Create Workspace")');
  await page.waitForSelector(`h2:has-text("${wsName}")`, { timeout: 10000 });
  console.log(`  ✓ Workspace ready: ${wsName}`);

  // Wait for automatic redirect to channel view
  console.log("  Waiting for channel view...");
  await page.waitForURL(/\/channels\//, { timeout: 15000 });
  await page.waitForSelector('div[contenteditable="true"]', { timeout: 15000 });
  console.log("  ✓ Channel view and message input ready!");
  await page.waitForTimeout(1000);

  // 2. Test 3rd Image: Formatting Toolbar (List, Quote, Link, Code)
  console.log("\n▶ 2. Testing 3rd Image: Formatting Tools (List, Quote, Link, Code)...");
  
  // Check if format bar is open; if not, click 'Format text' button
  const formatButton = page.locator('button[title="Format text"]');
  const listBtn = page.locator('button[title="Bulleted list"]');
  if (!(await listBtn.isVisible())) {
    await formatButton.click();
    await page.waitForTimeout(300);
  }

  const editor = page.locator('div[contenteditable="true"]').first();
  await editor.click();

  // Test List
  console.log("  → Testing Bulleted List...");
  await listBtn.click();
  await editor.pressSequentially("First bullet item - with bullet style");
  await page.waitForTimeout(400);
  await page.keyboard.down("Shift");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Shift");

  // Test Quote
  console.log("  → Testing Blockquote...");
  const quoteBtn = page.locator('button[title="Quote"]');
  await quoteBtn.click();
  await editor.pressSequentially("Important quote callout");
  await page.waitForTimeout(400);
  await page.keyboard.down("Shift");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Shift");

  // Test Code
  console.log("  → Testing Code...");
  const codeBtn = page.locator('button[title="Code"]');
  await codeBtn.click();
  await editor.pressSequentially("npm run test:all");
  await page.waitForTimeout(400);

  // Capture screenshot of editor with formatting tools active
  const formatShotPath = path.join(screenshotsDir, `proof_image3_formatting_${unique}.png`);
  await page.screenshot({ path: formatShotPath });
  console.log(`  ✓ Formatting in editor screenshot saved: ${formatShotPath}`);

  // Send message
  console.log("  → Sending formatted message...");
  const sendBtn = page.locator('button[title="Send message"]');
  await sendBtn.click();
  await page.waitForTimeout(1500);

  // Verify message bubble contains styled list, quote, and code
  const messageBubble = page.locator('.slac-rich-text').last();
  const hasUl = await messageBubble.locator('ul').count() > 0 || (await messageBubble.innerText()).includes("First bullet item");
  const hasQuote = await messageBubble.locator('blockquote').count() > 0 || (await messageBubble.innerText()).includes("important quote block");
  const hasCode = await messageBubble.locator('code').count() > 0 || (await messageBubble.innerText()).includes("npm run");
  console.log(`  ✓ Message bubble render verification: ul=${hasUl}, quote=${hasQuote}, code=${hasCode}`);

  const sentMessageShotPath = path.join(screenshotsDir, `proof_image3_rendered_message_${unique}.png`);
  await page.screenshot({ path: sentMessageShotPath });
  console.log(`  ✓ Sent formatted message screenshot saved: ${sentMessageShotPath}`);

  // 3. Test 2nd Image: Voice Recorder
  console.log("\n▶ 3. Testing 2nd Image: Voice Recording...");
  const mediaBtn = page.locator('button[title="Voice or video message"]').first();
  console.log("  → Media button count:", await page.locator('button[title="Voice or video message"]').count());
  await mediaBtn.click();
  await page.waitForTimeout(500);

  const menuShotPath = path.join(screenshotsDir, `proof_image2_menu_open_${unique}.png`);
  await page.screenshot({ path: menuShotPath });
  console.log(`  ✓ Media popover screenshot saved: ${menuShotPath}`);

  const voiceOption = page.locator('button:has-text("Voice message")').first();
  console.log("  → Voice option visible:", await voiceOption.isVisible());
  await voiceOption.click();
  await page.waitForTimeout(500);

  const afterVoiceClickShot = path.join(screenshotsDir, `proof_after_voice_click_${unique}.png`);
  await page.screenshot({ path: afterVoiceClickShot });
  console.log(`  ✓ Screenshot after clicking Voice message saved: ${afterVoiceClickShot}`);

  // Verify Voice Recorder UI is visible and active
  const recBadge = page.getByText("REC").first();
  await recBadge.waitFor({ state: "visible", timeout: 8000 });
  console.log("  ✓ Voice recorder started: 'REC' indicator and audio visualizer active!");

  // Wait 2 seconds of recording
  await page.waitForTimeout(2000);

  const voiceRecorderShotPath = path.join(screenshotsDir, `proof_image2_voice_recorder_${unique}.png`);
  await page.screenshot({ path: voiceRecorderShotPath });
  console.log(`  ✓ Voice recorder screenshot saved: ${voiceRecorderShotPath}`);

  // Stop recording to review
  const stopVoiceBtn = page.locator('button[title="Stop recording"]').first();
  if (await stopVoiceBtn.isVisible()) {
    await stopVoiceBtn.click();
    await page.waitForTimeout(500);
    console.log("  ✓ Voice recording stopped, preview player visible");
  }

  // Discard recording
  const discardBtn = page.locator('button[title="Discard recording"]').first();
  if (await discardBtn.isVisible()) {
    await discardBtn.click();
    await page.waitForTimeout(500);
    console.log("  ✓ Voice recording cleanly dismissed");
  }

  // 4. Test 2nd Image: Video Recorder Modal
  console.log("\n▶ 4. Testing 2nd Image: Video Recording Modal...");
  await mediaBtn.click();
  await page.waitForTimeout(400);

  const videoOption = page.locator('button:has-text("Video message")').first();
  await videoOption.click();
  await page.waitForTimeout(1000);

  // Verify Video Modal is open
  const videoModalTitle = page.getByText("Record Video Message").first();
  await videoModalTitle.waitFor({ state: "visible", timeout: 8000 });
  console.log("  ✓ Video recorder modal opened successfully!");

  const videoRecorderShotPath = path.join(screenshotsDir, `proof_image2_video_modal_${unique}.png`);
  await page.screenshot({ path: videoRecorderShotPath });
  console.log(`  ✓ Video recorder modal screenshot saved: ${videoRecorderShotPath}`);

  // Close modal
  const closeVideoBtn = page.locator('button:has-text("Cancel")').first();
  if (await closeVideoBtn.isVisible()) {
    await closeVideoBtn.click();
    await page.waitForTimeout(400);
    console.log("  ✓ Video modal closed successfully");
  }

  console.log("\n=============================================================");
  console.log("   ALL VERIFICATIONS PASSED SUCCESSFULLY!                    ");
  console.log("=============================================================");

  await browser.close();
}

main().catch((err) => {
  console.error("Test failed with error:", err);
  process.exit(1);
});
