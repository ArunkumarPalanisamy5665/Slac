import { webkit } from "playwright";
import path from "node:path";

const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function main() {
  console.log("=============================================================");
  console.log("   SLAC FULL MULTI-USER JOURNEY LIVE TEST                    ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const aliceEmail = `alice.${unique}@slac.test`;
  const bobEmail = `bob.${unique}@slac.test`;

  // Launch WebKit browser engine with visible window and slowMo
  const browser = await webkit.launch({
    headless: false,
    slowMo: 800, // 800ms delay so every action is clearly visible
  });

  // Window 1: Alice (Admin / Creator)
  console.log("▶ STEP 1: Launching Window 1 for Alice...");
  const aliceContext = await browser.newContext({
    viewport: { width: 720, height: 750 },
  });
  const alicePage = await aliceContext.newPage();

  // 1. Register Alice
  console.log("▶ STEP 2: Alice navigating to http://localhost:3001/register...");
  await alicePage.goto("http://localhost:3001/register", { waitUntil: "domcontentloaded" });
  await alicePage.fill('#name-input', "Alice Founder");
  await alicePage.fill('#email-input', aliceEmail);
  await alicePage.fill('#password-input', "Password123!");
  console.log("  ✓ Alice submitting registration form...");
  await alicePage.click('button[type="submit"]');

  // Wait for redirect to home
  await alicePage.waitForURL((url) => !url.pathname.includes("/register"), { timeout: 10000 });
  console.log(`  ✓ Alice registered and redirected to: ${alicePage.url()}`);
  await alicePage.waitForTimeout(1000);

  // 2. Alice Creates Workspace
  console.log("▶ STEP 3: Alice creating workspace...");
  const createWsBtn = alicePage.locator('button:has-text("Create Workspace")').first();
  await createWsBtn.waitFor({ state: "visible", timeout: 8000 });
  await createWsBtn.click();

  const wsName = `Acme Live Corp ${unique.toString().slice(-4)}`;
  const wsSlug = `acme-live-${unique.toString().slice(-4)}`;
  await alicePage.fill('input[placeholder="e.g. Acme Corporation"]', wsName);
  await alicePage.fill('input[placeholder="e.g. acme-corp"]', wsSlug);
  await alicePage.click('button[type="submit"]:has-text("Create Workspace")');

  // Wait for workspace dashboard
  await alicePage.waitForURL((url) => url.pathname.length > 10, { timeout: 10000 });
  const workspaceId = alicePage.url().split("/")[3];
  console.log(`  ✓ Workspace created successfully! ID: ${workspaceId} (URL: ${alicePage.url()})`);
  await alicePage.waitForTimeout(1000);

  // 3. Alice Creates Channel #announcements
  console.log("▶ STEP 4: Alice creating channel #announcements...");
  const addChanBtn = alicePage.locator('button[title="Create a channel"]').first();
  await addChanBtn.click();
  await alicePage.waitForSelector('text=Create a channel', { timeout: 5000 });

  await alicePage.fill('input[placeholder="e.g. plan-launch"]', "announcements");
  await alicePage.fill('input[placeholder*="What\'s this channel about"]', "Company wide announcements");
  await alicePage.click('button[type="submit"]:has-text("Create Channel")');

  await alicePage.waitForTimeout(1500);
  const announcementsUrl = alicePage.url();
  console.log(`  ✓ Channel #announcements created and opened! URL: ${announcementsUrl}`);

  // 4. Alice Posts Welcome Message
  console.log("▶ STEP 5: Alice posting welcome announcement in #announcements...");
  const msgInput = alicePage.locator('textarea[placeholder*="Message"]').first();
  await msgInput.waitFor({ state: "visible", timeout: 8000 });
  const welcomeText = "Welcome team to Acme Live Corp! Happy collaborating.";
  await msgInput.fill(welcomeText);
  await alicePage.keyboard.press("Enter");
  await alicePage.waitForSelector(`text=${welcomeText}`, { timeout: 8000 });
  console.log(`  ✓ Welcome message posted in channel feed!`);

  // 5. Alice Invites Bob
  console.log(`▶ STEP 6: Alice inviting Bob (${bobEmail}) to the workspace...`);
  // Click workspace menu dropdown in sidebar
  const wsHeader = alicePage.locator('h2:has-text("Acme Live Corp")').first();
  await wsHeader.click();
  await alicePage.waitForSelector('text=Invite people to workspace', { timeout: 5000 });
  await alicePage.click('button:has-text("Invite people to workspace")');

  await alicePage.waitForSelector('text=Invite to', { timeout: 5000 });
  const inviteEmailInput = alicePage.locator('div.fixed input[type="email"]').first();
  await inviteEmailInput.fill(bobEmail);
  await alicePage.click('button[type="submit"]:has-text("Send Invitation")');

  // Wait for invite token link to be generated
  const doneBtn = alicePage.locator('button:has-text("Done")');
  await doneBtn.waitFor({ state: "visible", timeout: 8000 });
  console.log("  ✓ Invitation generated with shareable link!");

  // Extract the generated invite token from the link input
  const inviteLinkInput = alicePage.locator('input[readonly]');
  const inviteUrl = await inviteLinkInput.inputValue();
  console.log(`  ✓ Extracted invite URL: ${inviteUrl}`);

  // Close invite modal by clicking Done
  await doneBtn.click();

  // 6. Window 2: Bob Opens Invitation Link
  console.log("\n▶ STEP 7: Launching Window 2 for Bob to join workspace...");
  const bobContext = await browser.newContext({
    viewport: { width: 720, height: 750 },
  });
  const bobPage = await bobContext.newPage();

  console.log(`  ✓ Bob navigating to invite URL: ${inviteUrl}`);
  await bobPage.goto(inviteUrl, { waitUntil: "domcontentloaded" });
  await bobPage.waitForSelector('text=Sign In to Accept Invitation', { timeout: 8000 });

  // Bob clicks "Create Account"
  console.log("  ✓ Bob clicks Create Account...");
  await bobPage.click('a:has-text("Create Account")');
  await bobPage.waitForURL((url) => url.pathname.includes("/register"), { timeout: 8000 });

  // Bob registers
  await bobPage.fill('#name-input', "Bob Engineer");
  await bobPage.fill('#email-input', bobEmail);
  await bobPage.fill('#password-input', "Password123!");
  await bobPage.click('button[type="submit"]');

  // Bob is redirected back to accept-invite page
  await bobPage.waitForURL((url) => url.pathname.includes("/accept-invite"), { timeout: 10000 });
  console.log("  ✓ Bob registered and redirected to accept invitation screen");
  await bobPage.waitForTimeout(1000);

  // Bob clicks "Join Workspace"
  console.log("  ✓ Bob clicks Join Workspace button...");
  const joinWsBtn = bobPage.locator('button:has-text("Join Workspace")');
  await joinWsBtn.click();

  // Bob redirected to workspace dashboard
  await bobPage.waitForURL((url) => url.pathname.includes(workspaceId), { timeout: 12000 });
  console.log(`  ✓ Bob successfully joined workspace! (Bob URL: ${bobPage.url()})`);
  await bobPage.waitForTimeout(1500);

  // 7. Bob Joins #announcements and Chats
  console.log("▶ STEP 8: Bob navigating to #announcements and replying...");
  await bobPage.waitForTimeout(2000); // allow workspace channels to fetch
  const annChanLink = bobPage.locator('a[href*="/channels/"]').filter({ hasText: "announcements" }).first();
  if (await annChanLink.isVisible({ timeout: 5000 }).catch(() => false)) {
    await annChanLink.click();
  } else {
    await bobPage.goto(announcementsUrl, { waitUntil: "domcontentloaded" });
  }

  await bobPage.waitForTimeout(1500);
  const bobMsgInput = bobPage.locator('textarea[placeholder*="Message"]').first();
  await bobMsgInput.waitFor({ state: "visible", timeout: 8000 });
  const bobReplyText = "Thanks Alice! Excited to join Acme Live Corp.";
  await bobMsgInput.fill(bobReplyText);
  await bobPage.keyboard.press("Enter");
  console.log(`  ✓ Bob posted message in #announcements: "${bobReplyText}"`);

  // Alice sees Bob's message in real time
  await alicePage.waitForSelector(`text=${bobReplyText}`, { timeout: 10000 });
  console.log("  ✓ Alice received Bob's message live via Socket.IO!");

  // 8. Direct Message Flow
  console.log("\n▶ STEP 9: Testing 1-on-1 Direct Messaging between Alice & Bob...");
  // Alice starts DM
  const newDmBtn = alicePage.locator('button[title="New direct message"]').first();
  await newDmBtn.click();
  await alicePage.waitForSelector('text=Direct Messages', { timeout: 5000 });
  await alicePage.waitForTimeout(1000);

  // Alice selects Bob Engineer
  const bobCandidate = alicePage.locator('button', { hasText: 'Bob Engineer' }).first();
  await bobCandidate.waitFor({ state: "visible", timeout: 8000 });
  await bobCandidate.click();

  // Alice lands in conversation
  await alicePage.waitForURL((url) => url.pathname.includes("/conversations/"), { timeout: 8000 });
  const dmConvUrl = alicePage.url();
  console.log(`  ✓ Alice opened Direct Message with Bob: ${dmConvUrl}`);

  const aliceDmInput = alicePage.locator('textarea[placeholder*="Message"]').first();
  await aliceDmInput.waitFor({ state: "visible", timeout: 8000 });
  const aliceDmText = "Hey Bob, let's sync on project architecture!";
  await aliceDmInput.fill(aliceDmText);
  await alicePage.keyboard.press("Enter");
  console.log(`  ✓ Alice sent DM: "${aliceDmText}"`);

  // Bob sees Direct Message or opens it
  await bobPage.waitForTimeout(2000);
  const dmLinkBob = bobPage.locator('a[href*="/conversations/"]').first();
  if (await dmLinkBob.isVisible({ timeout: 5000 }).catch(() => false)) {
    await dmLinkBob.click();
  } else {
    await bobPage.goto(dmConvUrl, { waitUntil: "domcontentloaded" });
  }
  console.log("  ✓ Bob opened Alice's Direct Message!");
  await bobPage.waitForSelector(`text=${aliceDmText}`, { timeout: 8000 });

  const bobDmInput = bobPage.locator('textarea[placeholder*="Message"]').first();
  await bobDmInput.waitFor({ state: "visible", timeout: 8000 });
  const bobDmReplyText = "Sounds great Alice! I am ready to start.";
  await bobDmInput.fill(bobDmReplyText);
  await bobPage.keyboard.press("Enter");
  console.log(`  ✓ Bob sent DM reply: "${bobDmReplyText}"`);

  // Alice receives Bob's DM reply
  await alicePage.waitForSelector(`text=${bobDmReplyText}`, { timeout: 8000 });
  console.log("  ✓ Alice received Bob's DM reply live in real time!");

  // Take final screenshots of both windows
  await alicePage.screenshot({ path: path.join(ARTIFACTS_DIR, "journey-alice-window.png") });
  await bobPage.screenshot({ path: path.join(ARTIFACTS_DIR, "journey-bob-window.png") });
  console.log("\n📸 Saved screenshots: journey-alice-window.png, journey-bob-window.png");

  console.log("\n=============================================================");
  console.log("   FULL MULTI-USER JOURNEY LIVE TEST COMPLETE (100% PASSED)  ");
  console.log("=============================================================");

  console.log("\n▶ Keeping both browser windows open for 15 seconds for visual inspection...");
  await alicePage.waitForTimeout(15000);

  await browser.close();
}

main().catch((err) => {
  console.error("❌ Journey Test Error:", err);
  process.exit(1);
});
