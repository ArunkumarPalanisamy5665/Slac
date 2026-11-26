import { chromium, webkit } from "playwright";
import { PrismaClient } from "../backend/node_modules/@prisma/client";
import path from "node:path";

const prisma = new PrismaClient();
const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function main() {
  console.log("Checking admin vs member permissions...");
  const ws = await prisma.workspace.findFirst({
    orderBy: { createdAt: "desc" },
    include: {
      channels: true,
      members: { include: { user: true } },
    },
  });
  if (!ws) throw new Error("No workspace found");

  const ownerMembership = ws.members.find((m) => m.role === "OWNER") || ws.members[0];

  // Find or create a MEMBER user (non-admin)
  let memberMembership = ws.members.find((m) => m.role === "MEMBER");
  if (!memberMembership) {
    const regularUser = await prisma.user.findFirst({
      where: { id: { not: ownerMembership.userId } },
    });
    if (regularUser) {
      memberMembership = await prisma.workspaceMembership.create({
        data: {
          workspaceId: ws.id,
          userId: regularUser.id,
          role: "MEMBER",
        },
        include: { user: true },
      });
    }
  }

  if (!memberMembership) {
    throw new Error("Could not find or create a regular member in workspace");
  }

  // Ensure member is in target channel with role MEMBER (not ADMIN)
  const targetChannel = ws.channels[0];
  await prisma.channelMembership.upsert({
    where: { channelId_userId: { channelId: targetChannel.id, userId: memberMembership.userId } },
    create: { channelId: targetChannel.id, userId: memberMembership.userId, role: "MEMBER" },
    update: { role: "MEMBER" },
  });

  console.log(`Testing with regular member: ${memberMembership.user.email} (Role: ${memberMembership.role})`);

  const browser = await chromium.launch({ headless: true }).catch(() => webkit.launch({ headless: true }));
  const context = await browser.newContext({ viewport: { width: 1280, height: 850 } });
  const page = await context.newPage();

  // 1. Log in as regular MEMBER
  await page.goto("http://localhost:3001/login", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('#email-input', { timeout: 8000 });
  await page.fill('#email-input', memberMembership.user.email);
  await page.fill('#password-input', "Password123!");
  await page.click('button[type="submit"]');

  await page.waitForSelector('text=Channels', { timeout: 10000 });
  console.log("Logged in as regular member. Navigating to workspace...");
  await page.goto(`http://localhost:3001/${ws.id}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1000);

  // Open Workspace Menu in sidebar
  const wsTrigger = page.locator('nav div:has(h2)').first();
  await wsTrigger.click();
  await page.waitForTimeout(600);

  // Check that "Invite people to workspace" and "Manage sent invitations" are HIDDEN
  const invitePeopleBtn = page.locator('button:visible:has-text("Invite people to workspace")');
  const manageSentBtn = page.locator('button:visible:has-text("Manage sent invitations")');

  const inviteVisible = await invitePeopleBtn.count();
  const manageSentVisible = await manageSentBtn.count();

  console.log(`Invite people visible for member: ${inviteVisible === 0 ? "NO (correct)" : "YES (error)"}`);
  console.log(`Manage sent invitations visible for member: ${manageSentVisible === 0 ? "NO (correct)" : "YES (error)"}`);

  if (inviteVisible > 0 || manageSentVisible > 0) {
    throw new Error("Admin-only invitation buttons are visible to regular member!");
  }

  // Close workspace dropdown
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  // 2. Open Channel Details modal as regular member
  console.log(`Navigating to channel #${targetChannel.name}...`);
  await page.goto(`http://localhost:3001/${ws.id}/channels/${targetChannel.id}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(`header button:has-text("${targetChannel.name}")`, { timeout: 10000 });

  await page.locator(`header button:has-text("${targetChannel.name}")`).first().click();
  await page.waitForSelector('button:has-text("About")', { timeout: 8000 });
  await page.locator('button:has-text("Members")').first().click();
  await page.waitForTimeout(1000);

  // Check that "Add people to #" section is HIDDEN for regular member
  const addPeopleSection = page.locator('text=Add people to');
  const addPeopleVisible = await addPeopleSection.count();
  console.log(`Add people section visible for member: ${addPeopleVisible === 0 ? "NO (correct)" : "YES (error)"}`);

  await page.screenshot({ path: path.join(ARTIFACTS_DIR, "member_restricted_channel_details.png") });
  console.log("Saved member_restricted_channel_details.png");

  if (addPeopleVisible > 0) {
    throw new Error("Add people to channel section is visible to regular member!");
  }

  // 3. Verify Backend Rejection when regular member attempts to add member via API
  console.log("Verifying backend permission check for addChannelMember...");
  const fakeTargetUser = await prisma.user.findFirst({
    where: { id: { notIn: [ownerMembership.userId, memberMembership.userId] } },
  });

  if (fakeTargetUser) {
    // Add fakeTargetUser to workspace
    await prisma.workspaceMembership.upsert({
      where: { workspaceId_userId: { workspaceId: ws.id, userId: fakeTargetUser.id } },
      create: { workspaceId: ws.id, userId: fakeTargetUser.id, role: "MEMBER" },
      update: {},
    });

    const addMemberRes = await page.evaluate(
      async ({ chanId, targetUid }) => {
        const res = await fetch(`/api/proxy/channels/${chanId}/members`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: targetUid }),
        });
        const data = await res.json();
        return { status: res.status, data };
      },
      { chanId: targetChannel.id, targetUid: fakeTargetUser.id },
    );

    console.log(`Backend addMember response status: ${addMemberRes.status} (expected 403 Forbidden)`);
    console.log(`Backend error message: ${addMemberRes.data?.message || addMemberRes.data?.error}`);

    if (addMemberRes.status !== 403) {
      throw new Error(`Expected status 403, got ${addMemberRes.status}`);
    }
  }

  await browser.close();
  await prisma.$disconnect();
  console.log("All admin-only permission tests passed successfully!");
}

main().catch(async (e) => {
  console.error("Test failed:", e);
  await prisma.$disconnect();
  process.exit(1);
});
