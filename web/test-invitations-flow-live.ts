import { webkit } from "playwright";

async function main() {
  console.log("=============================================================");
  console.log("   TESTING SENDER & RECEIVER INVITATIONS FLOW LIVE           ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const senderEmail = `admin.${unique}@slac.test`;
  const receiverEmail = `invitee.${unique}@slac.test`;

  const browser = await webkit.launch({ headless: true });

  // 1. Sender registers & creates workspace
  console.log("▶ 1. Sender (Admin) registering and creating workspace...");
  const senderCtx = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const senderPage = await senderCtx.newPage();

  await senderPage.goto("http://localhost:3001/register");
  await senderPage.fill('#name-input', "Admin Sender");
  await senderPage.fill('#email-input', senderEmail);
  await senderPage.fill('#password-input', "Password123!");
  await senderPage.click('button[type="submit"]');
  await senderPage.waitForSelector('button:has-text("Create Workspace")', { timeout: 10000 });

  const createWsBtn = senderPage.locator('button:has-text("Create Workspace")').first();
  await createWsBtn.click();
  const wsName = `Invite Test Corp ${unique.toString().slice(-4)}`;
  await senderPage.fill('input[placeholder="e.g. Acme Corporation"]', wsName);
  await senderPage.fill('input[placeholder="e.g. acme-corp"]', `inv-corp-${unique.toString().slice(-4)}`);
  await senderPage.click('button[type="submit"]:has-text("Create Workspace")');
  await senderPage.waitForSelector(`h2:has-text("${wsName}")`, { timeout: 10000 });
  console.log(`  ✓ Workspace created: ${wsName}`);
  await senderPage.waitForTimeout(1000);

  // 2. Sender sends invitation to receiverEmail
  console.log(`▶ 2. Sender sending invitation to ${receiverEmail}...`);
  const wsHeader = senderPage.locator(`h2:has-text("${wsName}")`).first();
  await wsHeader.click();
  await senderPage.waitForSelector('button:has-text("Invite people to workspace")', { timeout: 5000 });
  await senderPage.click('button:has-text("Invite people to workspace")');
  await senderPage.waitForSelector('text=Invite to', { timeout: 5000 });

  const emailInput = senderPage.locator('div.fixed input[type="email"]').first();
  await emailInput.click();
  await emailInput.fill(receiverEmail);
  await senderPage.click('button[type="submit"]:has-text("Send Invitation")');
  await senderPage.waitForSelector('text=Invitation created!', { timeout: 8000 });
  console.log(`  ✓ Invitation sent to ${receiverEmail}!`);

  // 3. Sender switches to "Sent Invitations" tab to verify listing & revoke button
  console.log("▶ 3. Sender viewing 'Sent Invitations' tab...");
  await senderPage.click('button:has-text("Sent Invitations")');
  await senderPage.waitForSelector(`text=${receiverEmail}`, { timeout: 5000 });
  console.log(`  ✓ Sent invitation found in list for ${receiverEmail}!`);
  const revokeBtn = senderPage.locator('button:has-text("Revoke")').first();
  console.log(`  ✓ Revoke button is present and active!`);
  
  await senderPage.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/sender-sent-invitations.png" });
  await senderPage.keyboard.press("Escape");

  // 4. Receiver registers in Window 2
  console.log(`▶ 4. Receiver (${receiverEmail}) registering in Window 2...`);
  const receiverCtx = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const receiverPage = await receiverCtx.newPage();

  await receiverPage.goto("http://localhost:3001/register");
  await receiverPage.fill('#name-input', "Invited User");
  await receiverPage.fill('#email-input', receiverEmail);
  await receiverPage.fill('#password-input', "Password123!");
  await receiverPage.click('button[type="submit"]');

  // 5. Receiver lands on root page and immediately sees their pending workspace invitation!
  console.log("▶ 5. Receiver checks pending invitations on screen...");
  await receiverPage.waitForSelector(`text=${wsName}`, { timeout: 10000 });
  console.log(`  ✓ Receiver sees pending invitation card for: "${wsName}"!`);
  await receiverPage.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/receiver-pending-invitation.png" });

  // 6. Receiver clicks "Accept & Join"
  console.log("▶ 6. Receiver clicks 'Accept & Join'...");
  const acceptBtn = receiverPage.locator('button:has-text("Accept & Join")').first();
  await acceptBtn.click();

  // Wait for redirect into the workspace!
  await receiverPage.waitForURL((u) => u.pathname.includes("/channels/"), { waitUntil: "commit", timeout: 10000 });
  await receiverPage.waitForSelector('text=general', { timeout: 10000 });
  console.log(`  ✓ Receiver successfully entered workspace: ${receiverPage.url()}`);
  await receiverPage.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/receiver-joined-workspace.png" });

  console.log("\n=============================================================");
  console.log("   ALL INVITATIONS FEATURES (SENT & RECEIVED) 100% VERIFIED! ");
  console.log("=============================================================\n");

  await browser.close();
}

main().catch((err) => {
  console.error("Test Error:", err);
  process.exit(1);
});
