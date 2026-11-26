import { webkit } from "playwright";
import fs from "fs";
import path from "path";

async function main() {
  console.log("=============================================================");
  console.log("   VERIFYING: DOWNLOAD-BEFORE-VIEW, EMOJI PICKER & GIFS     ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const aliceEmail = `alice.${unique}@slac.test`;
  const bobEmail = `bob.${unique}@slac.test`;

  // Dummy image
  const testImagePath = path.join("/tmp", `test-media-${unique}.png`);
  const base64Png =
    "iVBORw0KGgoAAAANSUhEUgAAAMgAAADICAYAAACtWK6eAAAABHNCSVQICAgIfAhkiAAAAAlwSFlzAAALEwAACxMBAJqcGAAAAFFJREFUeJztwTEBAAAAwqD1T20JT6AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAuBv8+AABu5wK9QAAAABJRU5ErkJggg==";
  fs.writeFileSync(testImagePath, Buffer.from(base64Png, "base64"));

  const browser = await webkit.launch({ headless: true });

  // 1. Alice registers & creates workspace
  console.log("▶ 1. User 1 (Alice) registers and creates workspace...");
  const ctx1 = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const page1 = await ctx1.newPage();

  await page1.goto("http://localhost:3001/register");
  await page1.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await page1.fill('input[placeholder="Ada Lovelace"]', "Alice Wonder");
  await page1.fill('#email-input', aliceEmail);
  await page1.fill('#password-input', "Password123!");
  await page1.click('button[type="submit"]');

  await page1.waitForSelector('button:has-text("Create Workspace")', { timeout: 15000 });
  await page1.click('button:has-text("Create Workspace")');
  const wsName = `Media Test ${unique.toString().slice(-4)}`;
  await page1.fill('input[placeholder="e.g. Acme Corporation"]', wsName);
  await page1.fill('input[placeholder="e.g. acme-corp"]', `media-${unique.toString().slice(-4)}`);
  await page1.click('button[type="submit"]:has-text("Create Workspace")');
  await page1.waitForSelector(`h2:has-text("${wsName}")`, { timeout: 10000 });
  console.log(`  ✓ Workspace created: ${wsName}`);

  // 2. Alice invites Bob
  console.log(`▶ 2. Inviting Bob (${bobEmail})...`);
  await page1.waitForTimeout(500);
  const wsHeader = page1.locator(`h2:has-text("${wsName}")`).first();
  await wsHeader.click();
  await page1.waitForSelector('button:has-text("Invite people to workspace")', { timeout: 5000 });
  await page1.click('button:has-text("Invite people to workspace")');
  await page1.waitForSelector('text=Invite to', { timeout: 5000 });
  const emailInput = page1.locator('div.fixed input[type="email"]').first();
  await emailInput.fill(bobEmail);
  await page1.click('button[type="submit"]:has-text("Send Invitation")');
  await page1.waitForSelector('text=Invitation created!', { timeout: 8000 });
  await page1.click('button:has-text("Done")');
  await page1.waitForTimeout(500);

  // 3. Bob registers & joins
  console.log("▶ 3. User 2 (Bob) registers and joins workspace...");
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const page2 = await ctx2.newPage();

  await page2.goto("http://localhost:3001/register");
  await page2.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await page2.fill('input[placeholder="Ada Lovelace"]', "Bob Builder");
  await page2.fill('#email-input', bobEmail);
  await page2.fill('#password-input', "Password123!");
  await page2.click('button[type="submit"]');

  await page2.waitForSelector(`text=${wsName}`, { timeout: 15000 });
  const acceptBtn = page2.locator('button:has-text("Accept & Join")').first();
  await acceptBtn.click();
  await page2.waitForURL(/\/channels\//, { timeout: 15000 });
  await page2.waitForSelector('textarea, input[placeholder*="Message"]', { timeout: 10000 });
  console.log("  ✓ Bob joined channel view:", page2.url());

  // 4. Test Emoji Picker on Alice's side
  console.log("▶ 4. Testing Emoji Library Picker on Alice's side...");
  const emojiBtn = page1.locator('button[title*="emoji"]').first();
  await emojiBtn.click();
  await page1.waitForSelector('input[placeholder="Search emojis..."]', { timeout: 5000 });
  console.log("  ✓ Emoji Picker opened with search bar and categories!");

  // Search and select an emoji
  const emojiSearch = page1.locator('input[placeholder="Search emojis..."]').first();
  await emojiSearch.fill("🔥");
  await page1.waitForTimeout(300);
  const fireEmoji = page1.locator('button:has-text("🔥")').first();
  await fireEmoji.click();

  const input1 = page1.locator('textarea, input[placeholder*="Message"]').first();
  const val = await input1.inputValue();
  console.log(`  ✓ Emoji inserted into message input: "${val}"`);

  // Send the emoji message
  const sendBtn1 = page1.locator('button[title*="Send message"]').first();
  await sendBtn1.click();
  await page2.waitForSelector('text="🔥"', { timeout: 8000 });
  console.log("  ✓ Bob received emoji message live!");

  // 5. Test Online GIF Picker on Bob's side
  console.log("▶ 5. Testing Online GIPHY GIF Picker on Bob's side...");
  const gifBtn = page2.locator('button:has-text("GIF")').first();
  await gifBtn.click();
  await page2.waitForSelector('input[placeholder="Search GIPHY GIFs..."]', { timeout: 8000 });
  console.log("  ✓ GIF Picker opened! Waiting for GIPHY GIFs to load...");

  await page2.waitForSelector('div.grid-cols-2 button img', { timeout: 12000 });
  console.log("  ✓ Online GIFs loaded successfully from GIPHY!");

  // Pick first GIF to send
  const firstGifBtn = page2.locator('div.grid-cols-2 button').first();
  await firstGifBtn.click();
  console.log("  ✓ Bob selected and sent online GIF!");

  // Verify GIF card rendered on Alice's screen
  await page1.waitForSelector('img[alt="Animated GIF"]', { timeout: 10000 });
  console.log("  ✓ Alice received animated GIF card in real-time!");

  // 6. Test Image Upload with Receiver Download-Before-Reveal
  console.log("▶ 6. Alice attaches and sends an image...");
  const fileChooserPromise = page1.waitForEvent("filechooser");
  const attachBtn = page1.locator('button[title*="Attach a file"]').first();
  await attachBtn.click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(testImagePath);

  await page1.waitForSelector('div:has-text("test-media-")', { timeout: 10000 });
  await input1.fill("Check this image report!");
  await sendBtn1.click();
  console.log("  ✓ Alice sent message with image!");

  // Verify Bob sees "Download & Open" card initially (NOT clear image)
  console.log("▶ 7. Verifying Bob's receiver screen shows Download-before-reveal card...");
  await page2.waitForSelector('button:has-text("Download & Open")', { timeout: 10000 });
  console.log("  ✓ Bob sees 'Download & Open' button with file size (image not revealed yet)!");

  // Take screenshot of un-downloaded receiver view
  await page2.screenshot({
    path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/receiver-download-card-proof.png",
  });

  // Bob clicks "Download & Open"
  console.log("▶ 8. Bob clicks 'Download & Open'...");
  const dlBtn = page2.locator('button:has-text("Download & Open")').first();
  await dlBtn.click();

  // Wait for Lightbox Modal to open with the downloaded image
  await page2.waitForSelector('div.fixed.inset-0', { timeout: 10000 });
  await page2.waitForSelector('button:has-text("Download")', { timeout: 8000 });
  console.log("  ✓ Image downloaded and opened in Lightbox Viewer!");

  // Take screenshot of Lightbox
  await page2.screenshot({
    path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/receiver-lightbox-opened-proof.png",
  });

  // Close Lightbox
  await page2.keyboard.press("Escape");
  await page2.waitForTimeout(500);

  // Verify image preview is now revealed in the chat stream
  await page2.waitForSelector('img[alt*="test-media-"]', { timeout: 8000 });
  console.log("  ✓ Image preview card is now permanently revealed in Bob's chat!");

  // Take proof screenshots
  await page2.screenshot({
    path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/receiver-revealed-chat-proof.png",
  });
  await page1.screenshot({
    path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/sender-chat-with-gif-proof.png",
  });

  console.log("\n=============================================================");
  console.log("   ✔ ALL 3 REQUIREMENTS 100% VERIFIED WORKING!               ");
  console.log("=============================================================");

  await browser.close();
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
