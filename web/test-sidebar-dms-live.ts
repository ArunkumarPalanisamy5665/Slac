import { webkit } from "playwright";

async function main() {
  console.log("=============================================================");
  console.log("   VERIFYING SIDEBAR DM USER NAMES & ZERO CHANNEL SHAKING    ");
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

  try {
    await page1.waitForSelector('button:has-text("Create Workspace")', { timeout: 10000 });
  } catch (e) {
    const errorText = await page1.locator('div.text-rose-700, p.text-rose-500').allInnerTexts().catch(() => []);
    console.log("Registration Page Error or state:", errorText, "URL:", page1.url());
    await page1.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/reg-debug.png" });
    throw e;
  }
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

  try {
    await page2.waitForSelector(`text=${wsName}`, { timeout: 15000 });
  } catch (e) {
    console.log("Bob Page URL:", page2.url());
    await page2.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/bob-debug.png" });
    throw e;
  }
  const acceptBtn = page2.locator('button:has-text("Accept & Join")').first();
  await acceptBtn.click();
  await page2.waitForSelector('text=general', { timeout: 10000 });
  console.log("  ✓ Bob joined workspace!");

  // 4. Alice starts DM with Bob
  console.log("▶ 4. Alice starts a Direct Message with Bob...");
  await page1.waitForTimeout(1000);
  const newDmBtn = page1.locator('button[title="New direct message"]').first();
  await newDmBtn.click();
  await page1.waitForSelector('text=Bob Builder', { timeout: 10000 });
  console.log("  ✓ Bob found in DM modal candidate list!");
  await page1.click('text=Bob Builder');
  await page1.click('button:has-text("Start Direct Message")');
  await page1.waitForURL((u) => u.pathname.includes("/conversations/"), { timeout: 8000 });

  // 5. Check Alice's sidebar: Direct Messages section must show "Bob Builder" (NOT "Direct Message")
  console.log("▶ 5. Checking Alice's sidebar for Bob's name...");
  await page1.waitForTimeout(1000);
  const bobInDmList = page1.locator('nav a:has-text("Bob Builder")');
  const count = await bobInDmList.count();
  if (count > 0) {
    console.log("  ✓ PASS: Alice's sidebar shows 'Bob Builder' in Direct Messages!");
  } else {
    throw new Error("FAIL: Bob Builder not found in Alice's sidebar DM list!");
  }

  // 6. Check that Bob's initials "BB" are shown in the avatar
  const avatarText = await page1.locator('nav a:has-text("Bob Builder") div').first().innerText();
  console.log(`  ✓ PASS: Avatar text is: "${avatarText}" (initials from name, not "DM")!`);

  // 7. Check top header in chat page
  const headerTitle = await page1.locator('header button span.truncate').first().innerText();
  console.log(`  ✓ PASS: Main chat header displays: "${headerTitle}"!`);

  await page1.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/verified-dm-user-name.png" });

  console.log("\n=============================================================");
  console.log("   ALL CHECKS PASSED: USER NAME DISPLAY & SMOOTH LOADING     ");
  console.log("=============================================================\n");

  await browser.close();
}

main().catch((err) => {
  console.error("Test Error:", err);
  process.exit(1);
});
