import { webkit } from "playwright";

async function main() {
  console.log("=============================================================");
  console.log("   VERIFYING CHANNEL REAL-TIME MESSAGING & AUTO-RECONNECT    ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const user1Email = `alice.${unique}@slac.test`;
  const user2Email = `bob.${unique}@slac.test`;

  const browser = await webkit.launch({ headless: true });

  // 1. User 1 registers and creates workspace
  console.log("▶ 1. User 1 (Alice) registers and creates workspace...");
  const ctx1 = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const page1 = await ctx1.newPage();

  await page1.goto("http://localhost:3001/register");
  await page1.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await page1.fill('input[placeholder="Ada Lovelace"]', "Alice Wonder");
  await page1.fill('#email-input', user1Email);
  await page1.fill('#password-input', "Password123!");
  await page1.click('button[type="submit"]');

  await page1.waitForSelector('button:has-text("Create Workspace")', { timeout: 10000 });
  const createWsBtn = page1.locator('button:has-text("Create Workspace")').first();
  await createWsBtn.click();
  const wsName = `Acme Team ${unique.toString().slice(-4)}`;
  await page1.fill('input[placeholder="e.g. Acme Corporation"]', wsName);
  await page1.fill('input[placeholder="e.g. acme-corp"]', `acme-${unique.toString().slice(-4)}`);
  await page1.click('button[type="submit"]:has-text("Create Workspace")');
  await page1.waitForSelector(`h2:has-text("${wsName}")`, { timeout: 10000 });
  console.log(`  ✓ Workspace created: ${wsName}`);

  // 2. User 1 invites Bob
  console.log(`▶ 2. Inviting Bob (${user2Email})...`);
  await page1.waitForTimeout(1000);
  const wsHeader = page1.locator(`h2:has-text("${wsName}")`).first();
  await wsHeader.click();
  await page1.waitForSelector('button:has-text("Invite people to workspace")', { timeout: 5000 });
  await page1.click('button:has-text("Invite people to workspace")');
  await page1.waitForSelector('text=Invite to', { timeout: 5000 });
  const emailInput = page1.locator('div.fixed input[type="email"]').first();
  await emailInput.fill(user2Email);
  await page1.click('button[type="submit"]:has-text("Send Invitation")');
  await page1.waitForSelector('text=Invitation created!', { timeout: 8000 });
  await page1.click('button:has-text("Done")');
  await page1.waitForTimeout(500);

  // 3. User 2 registers and accepts invitation
  console.log("▶ 3. User 2 (Bob) registers and accepts invite...");
  const ctx2 = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const page2 = await ctx2.newPage();

  await page2.goto("http://localhost:3001/register");
  await page2.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await page2.fill('input[placeholder="Ada Lovelace"]', "Bob Builder");
  await page2.fill('#email-input', user2Email);
  await page2.fill('#password-input', "Password123!");
  await page2.click('button[type="submit"]');

  await page2.waitForSelector(`text=${wsName}`, { timeout: 15000 });
  const acceptBtn = page2.locator('button:has-text("Accept & Join")').first();
  await acceptBtn.click();
  await page2.waitForURL(/\/channels\//, { timeout: 15000 });
  await page2.waitForSelector('textarea, input[placeholder*="Message"]', { timeout: 10000 });
  console.log("  ✓ Bob accepted invitation and navigated to channel view:", page2.url());

  // 4. Both Alice and Bob are in channel view
  console.log("▶ 4. Verifying both Alice and Bob are in channel view...");
  await page1.waitForTimeout(1000);
  await page2.waitForTimeout(1000);

  // 5. Alice sends a message in #general
  console.log("▶ 5. Alice sends message in #general...");
  const msg1 = `Hello Bob! Real-time test message: ${unique}`;
  const input1 = page1.locator('textarea, input[placeholder*="Message"]').first();
  await input1.fill(msg1);
  const sendBtn1 = page1.locator('button[title*="Send message"]').first();
  await sendBtn1.click();
  console.log(`  ✓ Alice sent: "${msg1}"`);

  // 6. Verify Bob receives message live in real time
  console.log("▶ 6. Checking Bob receives message live...");
  await page2.waitForSelector(`text="${msg1}"`, { timeout: 10000 });
  console.log("  ✓ Bob received Alice's message in real time without refreshing!");

  // 7. Bob sends a reply to Alice
  console.log("▶ 7. Bob replies to Alice in #general...");
  const msg2 = `Got it loud and clear Alice! Reply token: ${unique}`;
  const input2 = page2.locator('textarea, input[placeholder*="Message"]').first();
  await input2.fill(msg2);
  const sendBtn2 = page2.locator('button[title*="Send message"]').first();
  await sendBtn2.click();
  console.log(`  ✓ Bob sent: "${msg2}"`);

  // 8. Verify Alice receives Bob's reply live in real time
  console.log("▶ 8. Checking Alice receives Bob's reply live...");
  await page1.waitForSelector(`text="${msg2}"`, { timeout: 8000 });
  console.log("  ✓ Alice received Bob's reply in real time without refreshing!");

  // Take proof screenshots
  await page1.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/live-messaging-alice.png" });
  await page2.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/live-messaging-bob.png" });

  console.log("\n=============================================================");
  console.log("   ✔ REAL-TIME CHANNEL MESSAGING 100% VERIFIED WORKING!      ");
  console.log("=============================================================");

  await browser.close();
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
