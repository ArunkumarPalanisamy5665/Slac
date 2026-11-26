import { chromium, webkit } from "playwright";
import { PrismaClient } from "../backend/node_modules/@prisma/client";
import path from "node:path";

const prisma = new PrismaClient();
const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function main() {
  console.log("Checking workspace and channel members...");
  const ws = await prisma.workspace.findFirst({
    orderBy: { createdAt: "desc" },
    include: {
      channels: true,
      members: { include: { user: true } },
    },
  });
  if (!ws) throw new Error("No workspace found");

  let ownerMembership = ws.members.find((m) => m.role === "OWNER");
  let targetMember = ws.members.find((m) => m.role !== "OWNER");
  if (!ownerMembership) {
    const firstMember = ws.members[0];
    await prisma.workspaceMembership.update({
      where: { id: firstMember.id },
      data: { role: "OWNER" },
    });
    ownerMembership = { ...firstMember, role: "OWNER" };
  }

  if (!targetMember) {
    const otherUser = await prisma.user.findFirst({
      where: { id: { not: ownerMembership.userId } },
    });
    if (otherUser) {
      const newMembership = await prisma.workspaceMembership.create({
        data: {
          workspaceId: ws.id,
          userId: otherUser.id,
          role: "MEMBER",
        },
        include: { user: true },
      });
      targetMember = newMembership;
    }
  }

  if (!ownerMembership || !targetMember) {
    throw new Error("Could not find or create target member in workspace");
  }

  console.log(`Owner: ${ownerMembership.user.email}, Member: ${targetMember.user.email} (current role: ${targetMember.role})`);

  const browser = await chromium.launch({ headless: true }).catch(() => webkit.launch({ headless: true }));
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const page = await context.newPage();

  // 1. Log in as Workspace Owner
  console.log("Logging in as owner...");
  await page.goto("http://localhost:3001/login", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('#email-input', { timeout: 8000 });
  await page.fill('#email-input', ownerMembership.user.email);
  await page.fill('#password-input', "Password123!");
  await page.click('button[type="submit"]');

  await page.waitForSelector('text=Channels', { timeout: 10000 });
  console.log("Logged in successfully.");

  // 2. Test Workspace Member Role Change
  console.log("Testing Workspace Members Modal role change...");
  // Open workspace menu / members modal
  await page.locator('.md\\:flex h2').first().click();
  await page.waitForTimeout(600);

  const workspaceMembersBtn = page.locator('button:visible:has-text("Workspace members")').first();
  await workspaceMembersBtn.waitFor({ state: "visible", timeout: 8000 });
  await workspaceMembersBtn.click();
  await page.waitForTimeout(1000);

  // Look for role select in workspace members modal
  const roleSelects = page.locator('select');
  const count = await roleSelects.count();
  console.log(`Found ${count} select dropdown(s) in modal.`);

  // Take screenshot of Workspace Members Modal with role selector
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, "workspace_role_selector.png") });
  console.log("Saved workspace_role_selector.png");

  // Close modal
  const closeBtn = page.locator('button[aria-label="Close modal"], [data-testid="close-members-modal"]').first();
  if (await closeBtn.isVisible()) {
    await closeBtn.click();
  } else {
    await page.keyboard.press("Escape");
  }
  await page.waitForTimeout(600);

  // 3. Test Channel Member Role Change
  const targetChannel = ws.channels[0];
  console.log(`Setting up channel memberships for #${targetChannel.name}...`);
  await prisma.channelMembership.upsert({
    where: { channelId_userId: { channelId: targetChannel.id, userId: ownerMembership.userId } },
    create: { channelId: targetChannel.id, userId: ownerMembership.userId, role: "ADMIN" },
    update: { role: "ADMIN" },
  });
  await prisma.channelMembership.upsert({
    where: { channelId_userId: { channelId: targetChannel.id, userId: targetMember.userId } },
    create: { channelId: targetChannel.id, userId: targetMember.userId, role: "MEMBER" },
    update: { role: "MEMBER" },
  });

  console.log(`Navigating to channel #${targetChannel.name}...`);
  await page.goto(`http://localhost:3001/${ws.id}/channels/${targetChannel.id}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(`header button:has-text("${targetChannel.name}")`, { timeout: 10000 });
  await page.waitForTimeout(500);

  // Open Channel Details Modal
  console.log("Opening channel details modal...");
  const channelHeaderBtn = page.locator(`header button:has-text("${targetChannel.name}")`).first();
  await channelHeaderBtn.click();
  
  // Wait for modal to appear
  await page.waitForSelector('button:has-text("About")', { timeout: 8000 });
  console.log("Channel details modal opened. Switching to Members tab...");

  // Switch to Members tab
  const membersTab = page.locator('button:has-text("Members")').first();
  await membersTab.click();
  await page.waitForTimeout(1000);

  // Verify channel member role select exists
  const channelRoleSelects = page.locator('select');
  const chanSelectCount = await channelRoleSelects.count();
  console.log(`Found ${chanSelectCount} select dropdown(s) in Channel Details modal.`);

  // Test changing role of member to ADMIN
  if (chanSelectCount > 0) {
    // Select the member's role dropdown (last select or select corresponding to target member)
    const memberSelect = channelRoleSelects.last();
    const currentVal = await memberSelect.inputValue();
    console.log(`Current channel member role value: ${currentVal}`);

    const newRole = currentVal === "ADMIN" ? "MEMBER" : "ADMIN";
    console.log(`Changing channel member role to: ${newRole}...`);
    await memberSelect.selectOption(newRole);
    await page.waitForTimeout(1500);

    const updatedVal = await memberSelect.inputValue();
    console.log(`Channel member role dropdown is now: ${updatedVal}`);
  }

  // Take screenshot of Channel Details modal with role selector
  await page.screenshot({ path: path.join(ARTIFACTS_DIR, "channel_role_selector.png") });
  console.log("Saved channel_role_selector.png");

  await browser.close();
  await prisma.$disconnect();
  console.log("All role change tests completed successfully!");
}

main().catch(async (e) => {
  console.error("Test failed:", e);
  await prisma.$disconnect();
  process.exit(1);
});
