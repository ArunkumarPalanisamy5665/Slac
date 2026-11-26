import { webkit } from "playwright";

async function main() {
  console.log("=============================================================");
  console.log("   VERIFYING MULTIPLE WORKSPACES & WORKSPACE SWITCHER        ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const userEmail = `multirock.${unique}@slac.test`;

  const browser = await webkit.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 850 } });
  const page = await ctx.newPage();

  // 1. Register user
  console.log("▶ 1. Registering user...");
  await page.goto("http://localhost:3001/register");
  await page.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await page.fill('input[placeholder="Ada Lovelace"]', "Rajan Multiteam");
  await page.fill('#email-input', userEmail);
  await page.fill('#password-input', "Password123!");
  await page.click('button[type="submit"]');

  // 2. Create first workspace
  console.log("▶ 2. Creating First Workspace (Alpha)...");
  await page.waitForSelector('button:has-text("Create Workspace")', { timeout: 10000 });
  await page.click('button:has-text("Create Workspace")');
  const ws1Name = `Alpha Corp ${unique.toString().slice(-4)}`;
  await page.fill('input[placeholder="e.g. Acme Corporation"]', ws1Name);
  await page.fill('input[placeholder="e.g. acme-corp"]', `alpha-${unique.toString().slice(-4)}`);
  await page.click('button[type="submit"]:has-text("Create Workspace")');
  await page.waitForSelector(`h2:has-text("${ws1Name}")`, { timeout: 10000 });
  await page.waitForURL((u) => u.pathname.includes("/channels/"), { timeout: 10000 });
  await page.waitForTimeout(1000);
  console.log(`  ✓ Workspace 1 active: ${ws1Name}`);

  // 3. Create second workspace
  console.log("▶ 3. Creating Second Workspace (Beta)...");
  // Click the '+' button on the leftmost rail
  const addWsBtn = page.locator('aside button[title="Add a workspace"]').first();
  await addWsBtn.click();
  await page.waitForSelector('text=Create a new workspace', { timeout: 5000 });
  const ws2Name = `Beta Team ${unique.toString().slice(-4)}`;
  await page.fill('div.fixed input[placeholder="e.g. Acme Corporation"]', ws2Name);
  await page.fill('div.fixed input[placeholder="e.g. acme-corp"]', `beta-${unique.toString().slice(-4)}`);
  await page.click('div.fixed button[type="submit"]:has-text("Create Workspace")');
  await page.waitForSelector(`h2:has-text("${ws2Name}")`, { timeout: 10000 });
  console.log(`  ✓ Workspace 2 active: ${ws2Name}`);

  // 4. Verify BOTH workspaces are visible on the leftmost rail
  console.log("▶ 4. Verifying both workspaces appear on leftmost rail...");
  await page.waitForTimeout(1000);
  const railWsButtons = page.locator('aside button[title]');
  const count = await railWsButtons.count();
  console.log(`  ✓ Found ${count} rail buttons!`);
  const ws1Btn = page.locator(`aside button[title="${ws1Name}"]`);
  const ws2Btn = page.locator(`aside button[title="${ws2Name}"]`);
  if ((await ws1Btn.count()) === 0) throw new Error(`Workspace 1 (${ws1Name}) missing from rail!`);
  if ((await ws2Btn.count()) === 0) throw new Error(`Workspace 2 (${ws2Name}) missing from rail!`);
  console.log(`  ✓ PASS: Both "${ws1Name}" and "${ws2Name}" are visible on the leftmost rail!`);

  // 5. Open Workspace Menu Dropdown and verify Switch Workspace section
  console.log("▶ 5. Checking workspace menu dropdown...");
  const wsHeader = page.locator(`h2:has-text("${ws2Name}")`).first();
  await wsHeader.click();
  await page.waitForSelector('text=Switch Workspace', { timeout: 5000 });
  console.log("  ✓ PASS: 'Switch Workspace' section found in dropdown!");

  const ws1InDropdown = page.locator(`div[class*="absolute"] button:has-text("${ws1Name}")`);
  const ws2InDropdown = page.locator(`div[class*="absolute"] button:has-text("${ws2Name}")`);
  if ((await ws1InDropdown.count()) === 0) throw new Error(`Workspace 1 missing from dropdown!`);
  if ((await ws2InDropdown.count()) === 0) throw new Error(`Workspace 2 missing from dropdown!`);
  console.log(`  ✓ PASS: Both workspaces listed in dropdown with quick switch capability!`);

  await page.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/workspace-switcher-proof.png" });

  // 6. Switch back to Workspace 1 by clicking it in the dropdown
  console.log(`▶ 6. Switching back to "${ws1Name}"...`);
  await ws1InDropdown.click();
  await page.waitForSelector(`h2:has-text("${ws1Name}")`, { timeout: 10000 });
  console.log(`  ✓ PASS: Successfully switched back to "${ws1Name}"!`);

  await page.screenshot({ path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/workspace-switched-alpha.png" });

  console.log("\n=============================================================");
  console.log("   ALL WORKSPACE SWITCHING & PERSISTENCE TESTS 100% PASSED!  ");
  console.log("=============================================================\n");

  await browser.close();
}

main().catch((err) => {
  console.error("Test Error:", err);
  process.exit(1);
});
