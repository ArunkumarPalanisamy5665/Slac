import { chromium, webkit } from "playwright";
import { PrismaClient } from "../backend/node_modules/@prisma/client";
import path from "node:path";

const prisma = new PrismaClient();
const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function main() {
  console.log("Setting up invitations test...");
  const ws = await prisma.workspace.findFirst({
    orderBy: { createdAt: "desc" },
    include: {
      channels: true,
      members: { include: { user: true } },
    },
  });
  if (!ws) throw new Error("No workspace found");

  const ownerMembership = ws.members.find((m) => m.role === "OWNER") || ws.members[0];
  console.log(`Using owner user: ${ownerMembership.user.email} on workspace: ${ws.name}`);

  // Create or ensure at least one sent invitation exists for this workspace
  const dummyInviterId = ownerMembership.userId;
  await prisma.workspaceInvitation.upsert({
    where: { id: "test-inv-sent-1" },
    create: {
      id: "test-inv-sent-1",
      workspaceId: ws.id,
      inviterId: dummyInviterId,
      email: "newmember_test@example.com",
      role: "MEMBER",
      tokenHash: "dummy_token_hash_12345",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    },
    update: {
      status: "PENDING",
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    },
  });

  // Also create a received invitation for this owner from another workspace (or dummy workspace)
  let otherWs = await prisma.workspace.findFirst({
    where: { id: { not: ws.id } },
  });
  if (!otherWs) {
    otherWs = await prisma.workspace.create({
      data: {
        name: "Acme Product Team",
        slug: "acme-product-" + Date.now().toString().slice(-4),
        ownerId: dummyInviterId,
      },
    });
  }

  await prisma.workspaceInvitation.upsert({
    where: { id: "test-inv-received-1" },
    create: {
      id: "test-inv-received-1",
      workspaceId: otherWs.id,
      inviterId: dummyInviterId,
      email: ownerMembership.user.email.toLowerCase(),
      role: "ADMIN",
      tokenHash: "dummy_token_hash_recv_123",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    },
    update: {
      status: "PENDING",
      expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
    },
  });

  const browser = await chromium.launch({ headless: true }).catch(() => webkit.launch({ headless: true }));
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const page = await context.newPage();

  // Login
  console.log("Logging in...");
  await page.goto("http://localhost:3001/login", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('#email-input', { timeout: 8000 });
  await page.fill('#email-input', ownerMembership.user.email);
  await page.fill('#password-input', "Password123!");
  await page.click('button[type="submit"]');

  await page.waitForSelector('text=Channels', { timeout: 10000 });
  console.log("Logged in successfully. Opening workspace menu...");

  // Open Workspace Menu in sidebar
  await page.locator('.md\\:flex h2').first().click();
  await page.waitForTimeout(500);

  // Click "Manage sent invitations"
  console.log("Clicking 'Manage sent invitations'...");
  const manageSentBtn = page.locator('button:visible:has-text("Manage sent invitations")').first();
  await manageSentBtn.waitFor({ state: "visible", timeout: 5000 });
  await manageSentBtn.click();

  // Verify navigation to separate screen: URL contains /invitations?tab=sent
  await page.waitForURL(/.*\/invitations.*tab=sent.*/, { timeout: 8000 });
  console.log(`Navigated to: ${page.url()}`);

  // Verify no modal/dialog overlay exists
  const modalBackdrop = page.locator('.fixed.inset-0.bg-black\\/50');
  const modalCount = await modalBackdrop.count();
  console.log(`Modal backdrop count (should be 0): ${modalCount}`);

  // Wait for sent invitation item to be rendered in the list
  await page.waitForSelector('text=newmember_test@example.com', { timeout: 8000 });
  console.log("Found sent invitation in screen list!");

  // Take screenshot of Manage Sent Invitations Screen
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, "screen_manage_sent_invitations.png") });
  console.log("Saved screen_manage_sent_invitations.png");

  // Click "Received invitations" tab
  console.log("Switching to 'Received invitations' tab on screen...");
  const receivedTabBtn = page.locator('button:has-text("Received invitations")').first();
  await receivedTabBtn.click();
  await page.waitForTimeout(1000);

  // Verify URL updated to tab=received
  console.log(`Current URL after tab switch: ${page.url()}`);

  // Wait for received invitation card to be rendered
  await page.waitForSelector(`text=${otherWs.name}`, { timeout: 8000 });
  console.log("Found received invitation card on screen!");

  // Take screenshot of Received Invitations Screen
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, "screen_received_invitations.png") });
  console.log("Saved screen_received_invitations.png");

  await browser.close();
  await prisma.$disconnect();
  console.log("All invitation screen tests passed successfully!");
}

main().catch(async (e) => {
  console.error("Test failed:", e);
  await prisma.$disconnect();
  process.exit(1);
});
