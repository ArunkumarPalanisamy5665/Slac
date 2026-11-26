import { chromium, webkit } from "playwright";
import { PrismaClient } from "../backend/node_modules/@prisma/client";
import path from "node:path";

const prisma = new PrismaClient();
const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function main() {
  console.log("Adding Bob to workspace in DB to verify adding to channel...");
  const ws = await prisma.workspace.findFirst({
    orderBy: { createdAt: "desc" },
    include: { channels: true, members: { include: { user: true } } },
  });
  if (!ws) throw new Error("No workspace");

  const bobUser = await prisma.user.findFirst({
    where: { email: { contains: "bob" } },
    orderBy: { createdAt: "desc" },
  });
  if (!bobUser) throw new Error("No bob user");

  // Add Bob to workspace
  await prisma.workspaceMembership.upsert({
    where: { workspaceId_userId: { workspaceId: ws.id, userId: bobUser.id } },
    create: { workspaceId: ws.id, userId: bobUser.id, role: "MEMBER" },
    update: {},
  });
  console.log(`Bob (${bobUser.displayName}) is now a member of workspace ${ws.name}!`);

  const browser = await chromium.launch({ headless: true }).catch(() => webkit.launch({ headless: true }));
  const context = await browser.newContext({ viewport: { width: 1200, height: 850 } });
  const page = await context.newPage();

  // Login as Alice
  const aliceMember = ws.members.find((m) => m.role === "OWNER");
  await page.goto("http://localhost:3001/login", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('#email-input', { timeout: 8000 });
  await page.fill('#email-input', aliceMember!.user.email);
  await page.fill('#password-input', "Password123!");
  await page.click('button[type="submit"]');

  await page.waitForSelector('text=Channels', { timeout: 10000 });
  const targetChannel = ws.channels.find((c) => c.name.startsWith("plan")) || ws.channels[0];
  console.log(`Navigating to channel #${targetChannel.name}...`);
  await page.goto(`http://localhost:3001/${ws.id}/channels/${targetChannel.id}`);
  await page.waitForSelector('header button', { timeout: 8000 });

  // Open Channel Details Modal
  const channelHeaderBtn = page.locator(`header button:has-text("${targetChannel.name}")`).first();
  await channelHeaderBtn.click();
  await page.waitForTimeout(800);

  // Click Members tab
  const membersTab = page.locator('button:has-text("Members")').first();
  await membersTab.click();
  await page.waitForTimeout(1200);

  // Verify Bob is in the select dropdown!
  const selectElem = page.locator('select').first();
  await selectElem.waitFor({ state: "visible", timeout: 5000 });
  console.log("✔ Select dropdown is visible!");

  // Select Bob
  await selectElem.selectOption({ value: bobUser.id });
  console.log("Selected Bob in dropdown!");

  // Click "Add" button
  const addBtn = page.locator('button:has-text("Add")').first();
  await addBtn.click();
  await page.waitForTimeout(2000);

  // Verify Bob is now in the channel members list
  const bobInMemberList = page.locator(`text=${bobUser.displayName}`).first();
  await bobInMemberList.waitFor({ state: "visible", timeout: 5000 });
  console.log(`✔ ${bobUser.displayName} successfully added to #${targetChannel.name} and visible in member list!`);

  const shotPath = path.join(ARTIFACTS_DIR, "issue3_channel_member_added_success.png");
  await page.screenshot({ path: shotPath });
  console.log("Saved screenshot:", shotPath);

  await browser.close();
}

main().catch(console.error).finally(() => prisma.$disconnect());
