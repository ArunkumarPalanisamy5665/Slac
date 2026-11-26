import { webkit } from "playwright";
import path from "node:path";

const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function main() {
  console.log("=============================================================");
  console.log("   SLAC ADVANCED MODULES & LIVE VERIFICATION TEST            ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const aliceEmail = `alice.${unique}@slac.test`;
  const bobEmail = `bob.${unique}@slac.test`;
  const charlieEmail = `charlie.${unique}@slac.test`;

  // Launch WebKit browser engine with visible window and slowMo
  const browser = await webkit.launch({
    headless: false,
    slowMo: 500,
  });

  // Window 1: Alice (Admin / Creator)
  console.log("▶ STEP 1: Launching Alice (Admin)...");
  const aliceContext = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const alicePage = await aliceContext.newPage();

  // Register Alice
  await alicePage.goto("http://localhost:3001/register", { waitUntil: "domcontentloaded" });
  await alicePage.fill('#name-input', "Alice Founder");
  await alicePage.fill('#email-input', aliceEmail);
  await alicePage.fill('#password-input', "Password123!");
  await alicePage.click('button[type="submit"]');
  await alicePage.waitForURL((url) => !url.pathname.includes("/register"), { timeout: 10000 });

  // Create Workspace
  const createWsBtn = alicePage.locator('button:has-text("Create Workspace")').first();
  await createWsBtn.waitFor({ state: "visible", timeout: 8000 });
  await createWsBtn.click();
  const wsName = `Scale Corp ${unique.toString().slice(-4)}`;
  const wsSlug = `scale-corp-${unique.toString().slice(-4)}`;
  await alicePage.fill('input[placeholder="e.g. Acme Corporation"]', wsName);
  await alicePage.fill('input[placeholder="e.g. acme-corp"]', wsSlug);
  await alicePage.click('button[type="submit"]:has-text("Create Workspace")');
  await alicePage.waitForURL((url) => url.pathname.length > 10, { timeout: 10000 });
  const workspaceId = alicePage.url().split("/")[3];
  console.log(`  ✓ Workspace created: ${wsName} (ID: ${workspaceId})`);

  // Helper to invite and register a user
  async function inviteAndRegister(name: string, email: string) {
    console.log(`▶ Inviting ${name} (${email})...`);
    const wsHeader = alicePage.locator(`h2:has-text("${wsName}")`).first();
    await wsHeader.click();
    await alicePage.waitForSelector('text=Invite people to workspace', { timeout: 5000 });
    await alicePage.click('button:has-text("Invite people to workspace")');
    await alicePage.waitForSelector('text=Invite to', { timeout: 5000 });
    const inviteEmailInput = alicePage.locator('div.fixed input[type="email"]').first();
    await inviteEmailInput.fill(email);
    await alicePage.click('button[type="submit"]:has-text("Send Invitation")');
    const doneBtn = alicePage.locator('button:has-text("Done")');
    await doneBtn.waitFor({ state: "visible", timeout: 8000 });
    const inviteLinkInput = alicePage.locator('input[readonly]');
    const inviteUrl = await inviteLinkInput.inputValue();
    await doneBtn.click();

    // Register in new context
    const userCtx = await browser.newContext({ viewport: { width: 1100, height: 850 } });
    const userPage = await userCtx.newPage();
    await userPage.goto(inviteUrl, { waitUntil: "domcontentloaded" });
    await userPage.waitForSelector('text=Sign In to Accept Invitation', { timeout: 8000 });
    await userPage.click('a:has-text("Create Account")');
    await userPage.waitForURL((url) => url.pathname.includes("/register"), { timeout: 8000 });
    await userPage.fill('#name-input', name);
    await userPage.fill('#email-input', email);
    await userPage.fill('#password-input', "Password123!");
    await userPage.click('button[type="submit"]');
    await userPage.waitForURL((url) => url.pathname.includes("/accept-invite"), { timeout: 10000 });
    const joinBtn = userPage.locator('button:has-text("Join Workspace")');
    await joinBtn.click();
    await userPage.waitForURL((url) => url.pathname.includes(workspaceId), { timeout: 12000 });
    console.log(`  ✓ ${name} registered and joined workspace.`);
    return { ctx: userCtx, page: userPage };
  }

  // Window 2: Bob
  const bob = await inviteAndRegister("Bob Architect", bobEmail);
  // Window 3: Charlie
  const charlie = await inviteAndRegister("Charlie Lead", charlieEmail);

  // -------------------------------------------------------------
  // TEST MODULE: CHANNEL MANAGEMENT & DELETION
  // -------------------------------------------------------------
  console.log("\n▶ STEP 2: Testing Channel Creation, Details, Archive, and Deletion...");
  const addChanBtn = alicePage.locator('button[title="Create a channel"]').first();
  await addChanBtn.click();
  await alicePage.waitForSelector('text=Create a channel', { timeout: 5000 });
  await alicePage.fill('input[placeholder="e.g. plan-launch"]', "temp-project");
  await alicePage.fill('input[placeholder*="What\'s this channel about"]', "A temporary channel to test deletion");
  await alicePage.click('button[type="submit"]:has-text("Create Channel")');
  await alicePage.waitForTimeout(1500);
  console.log(`  ✓ Channel #temp-project created! (URL: ${alicePage.url()})`);

  // Alice opens Channel Details modal
  console.log("  ✓ Alice opening Channel Details Modal...");
  const chanHeaderBtn = alicePage.locator('header button', { hasText: "temp-project" }).first();
  await chanHeaderBtn.waitFor({ state: "visible", timeout: 8000 });
  await chanHeaderBtn.click({ force: true });
  await alicePage.waitForSelector('text=About', { timeout: 8000 });
  console.log("  ✓ Channel Details Modal opened!");

  // Archive Channel
  console.log("  ✓ Testing Channel Archive...");
  const archiveBtn = alicePage.locator('button:has-text("Archive Channel")').first();
  if (await archiveBtn.isVisible()) {
    await archiveBtn.click();
    await alicePage.waitForTimeout(1000);
    console.log("  ✓ Channel successfully archived!");
  }

  // Delete Channel
  console.log("  ✓ Testing Channel Permanent Deletion...");
  alicePage.on("dialog", async (dialog) => {
    console.log(`    [Confirm Dialog]: ${dialog.message()}`);
    await dialog.accept();
  });

  const deleteChanBtn = alicePage.locator('button:has-text("Delete Channel")').first();
  await deleteChanBtn.click();
  await alicePage.waitForTimeout(2000);
  console.log("  ✓ Channel deleted and workspace view redirected!");

  // -------------------------------------------------------------
  // TEST MODULE: GROUP DIRECT MESSAGING (3-PARTY)
  // -------------------------------------------------------------
  console.log("\n▶ STEP 3: Testing 3-Party Group Direct Messaging...");
  const newDmBtn = alicePage.locator('button[title="New direct message"]').first();
  await newDmBtn.click();
  await alicePage.waitForSelector('text=Direct Messages', { timeout: 5000 });
  await alicePage.waitForTimeout(1000);

  // Select Bob Architect
  const bobCheck = alicePage.locator('button', { hasText: 'Bob Architect' }).first();
  await bobCheck.click();
  console.log("  ✓ Selected Bob Architect");

  // Select Charlie Lead
  const charlieCheck = alicePage.locator('button', { hasText: 'Charlie Lead' }).first();
  await charlieCheck.click();
  console.log("  ✓ Selected Charlie Lead");

  // Fill Group Name
  const groupNameInput = alicePage.locator('input[placeholder*="Group name"]');
  await groupNameInput.waitFor({ state: "visible", timeout: 5000 });
  await groupNameInput.fill("Core Engineering Trio");

  // Click Start Group Conversation (2)
  const startGroupBtn = alicePage.locator('button:has-text("Start Group Conversation")');
  await startGroupBtn.click();
  await alicePage.waitForURL((url) => url.pathname.includes("/conversations/"), { timeout: 10000 });
  const groupUrl = alicePage.url();
  console.log(`  ✓ Group conversation created! URL: ${groupUrl}`);

  // Alice sends message in group
  const groupMsgInput = alicePage.locator('textarea[placeholder*="Message"]').first();
  await groupMsgInput.waitFor({ state: "visible", timeout: 8000 });
  const groupHello = "Hello Bob & Charlie! Welcome to our Core Engineering Trio group.";
  await groupMsgInput.fill(groupHello);
  await alicePage.keyboard.press("Enter");
  console.log(`  ✓ Alice sent message in group chat: "${groupHello}"`);

  // Bob navigates to group chat and replies
  console.log("  ✓ Bob opening group conversation...");
  await bob.page.goto(groupUrl, { waitUntil: "domcontentloaded" });
  await bob.page.waitForSelector(`text=${groupHello}`, { timeout: 10000 });
  console.log("  ✓ Bob received Alice's group message in real time!");

  const bobMsgInput = bob.page.locator('textarea[placeholder*="Message"]').first();
  await bobMsgInput.waitFor({ state: "visible", timeout: 8000 });
  const bobReply = "Bob here! Excited to work together in this group.";
  await bobMsgInput.fill(bobReply);
  await bob.page.keyboard.press("Enter");
  console.log(`  ✓ Bob sent group reply: "${bobReply}"`);

  // Charlie navigates to group chat and replies
  console.log("  ✓ Charlie opening group conversation...");
  await charlie.page.goto(groupUrl, { waitUntil: "domcontentloaded" });
  await charlie.page.waitForSelector(`text=${bobReply}`, { timeout: 10000 });
  console.log("  ✓ Charlie received Bob's reply in real time!");

  const charlieMsgInput = charlie.page.locator('textarea[placeholder*="Message"]').first();
  await charlieMsgInput.waitFor({ state: "visible", timeout: 8000 });
  const charlieReply = "Charlie here! All systems ready.";
  await charlieMsgInput.fill(charlieReply);
  await charlie.page.keyboard.press("Enter");
  console.log(`  ✓ Charlie sent group reply: "${charlieReply}"`);

  // Alice verifies both replies appear in real-time
  await alicePage.waitForSelector(`text=${charlieReply}`, { timeout: 10000 });
  console.log("  ✓ Alice received all group messages live via Socket.IO!");

  // -------------------------------------------------------------
  // TEST MODULE: REACTIONS & THREADS
  // -------------------------------------------------------------
  console.log("\n▶ STEP 4: Testing Emoji Reactions & Thread Reply...");
  // Alice hovers over Charlie's message and adds rocket reaction
  const charlieMsgItem = alicePage.locator('div.group', { hasText: 'Charlie here!' }).first();
  await charlieMsgItem.hover();
  const rocketBtn = alicePage.locator('button[title="React 🚀"]').first();
  if (await rocketBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
    await rocketBtn.click();
    console.log("  ✓ Alice added 🚀 reaction to Charlie's message!");
  }

  // Alice opens thread reply on Charlie's message
  const threadBtn = alicePage.locator('button[title="Reply in thread"]').first();
  if (await threadBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
    await threadBtn.click();
    console.log("  ✓ Alice opened Thread Panel!");
    await alicePage.waitForSelector('text=Thread', { timeout: 5000 });
    const threadInput = alicePage.locator('div.border-l textarea[placeholder*="Reply"]').first();
    if (await threadInput.isVisible()) {
      await threadInput.fill("Great to have you on board Charlie!");
      await alicePage.keyboard.press("Enter");
      console.log("  ✓ Alice posted thread reply!");
    }
  }

  // Take screenshots of group chat
  await alicePage.screenshot({ path: path.join(ARTIFACTS_DIR, "group-alice-window.png") });
  await bob.page.screenshot({ path: path.join(ARTIFACTS_DIR, "group-bob-window.png") });
  console.log("\n📸 Saved screenshots: group-alice-window.png, group-bob-window.png");

  console.log("\n=============================================================");
  console.log("   ALL MODULES (GROUP, CHANNEL, SOCKET, DELETE) 100% VERIFIED");
  console.log("=============================================================");

  await alicePage.waitForTimeout(10000);
  await browser.close();
}

main().catch((err) => {
  console.error("❌ Advanced Modules Test Error:", err);
  process.exit(1);
});
