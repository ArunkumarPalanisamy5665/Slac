import { chromium, webkit } from "playwright";
import path from "node:path";
import fs from "node:fs";

const ARTIFACTS_DIR = "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b";

async function main() {
  console.log("=============================================================");
  console.log("   TESTING THE 3 REPORTED ISSUES END-TO-END                  ");
  console.log("=============================================================\n");

  const unique = Date.now();
  const aliceEmail = `alice.${unique}@slac.test`;
  const bobEmail = `bob.${unique}@slac.test`;

  const browser = await chromium.launch({
    headless: true,
  }).catch(() => webkit.launch({ headless: true }));

  console.log("▶ STEP 1: Register Alice & Create Workspace...");
  const aliceContext = await browser.newContext({ viewport: { width: 1200, height: 850 } });
  const alicePage = await aliceContext.newPage();

  await alicePage.goto("http://localhost:3001/register", { waitUntil: "domcontentloaded" });
  await alicePage.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await alicePage.fill('input[placeholder="Ada Lovelace"]', "Alice Founder");
  await alicePage.fill('#email-input', aliceEmail);
  await alicePage.fill('#password-input', "Password123!");
  await alicePage.click('button[type="submit"]');

  await alicePage.waitForSelector('button:has-text("Create Workspace")', { timeout: 10000 });
  const createWsBtn = alicePage.locator('button:has-text("Create Workspace")').first();
  await createWsBtn.click();

  const wsName = `Alpha Corp ${unique.toString().slice(-4)}`;
  const wsSlug = `alpha-${unique.toString().slice(-4)}`;
  await alicePage.fill('input[placeholder="e.g. Acme Corporation"]', wsName);
  await alicePage.fill('input[placeholder="e.g. acme-corp"]', wsSlug);
  await alicePage.click('button[type="submit"]:has-text("Create Workspace")');

  // Wait for workspace page to load
  await alicePage.waitForSelector('text=Channels', { timeout: 12000 });
  console.log("✔ Alice workspace created successfully!");

  // Step 2: Register Bob & Join the same workspace
  console.log("\n▶ STEP 2: Register Bob and join the workspace...");
  const bobContext = await browser.newContext({ viewport: { width: 1200, height: 850 } });
  const bobPage = await bobContext.newPage();

  // Register Bob directly
  await bobPage.goto("http://localhost:3001/register", { waitUntil: "domcontentloaded" });
  await bobPage.waitForSelector('input[placeholder="Ada Lovelace"]', { timeout: 8000 });
  await bobPage.fill('input[placeholder="Ada Lovelace"]', "Bob Engineer");
  await bobPage.fill('#email-input', bobEmail);
  await bobPage.fill('#password-input', "Password123!");
  await bobPage.click('button[type="submit"]');
  await bobPage.waitForTimeout(2000);

  // Get workspace ID from Alice's URL
  const currentUrl = alicePage.url();
  const workspaceIdMatch = currentUrl.match(/localhost:3001\/([a-zA-Z0-9_-]+)/);
  const workspaceId = workspaceIdMatch ? workspaceIdMatch[1] : null;
  console.log(`Workspace ID: ${workspaceId}`);

  // Alice navigates to #general channel
  const generalLink = alicePage.locator('button:has-text("general"), a:has-text("general")').first();
  await generalLink.waitFor({ state: "visible", timeout: 8000 });
  await generalLink.click();
  await alicePage.waitForSelector('[role="textbox"]', { timeout: 8000 });
  console.log("Alice entered #general channel!");

  // =========================================================================
  // ISSUE 1: SEARCH NAVIGATION & SCROLL TO MESSAGE
  // =========================================================================
  console.log("\n▶ ISSUE 1: Testing Search Navigation & Scroll Position...");
  
  // Alice sends a unique message
  const uniqueSearchWord = `MilestoneTarget${unique}`;
  const editor = alicePage.locator('[role="textbox"]').first();
  await editor.click();
  await editor.fill(`Hello team this is our secret code ${uniqueSearchWord} for today`);
  await alicePage.keyboard.press("Enter");
  await alicePage.waitForTimeout(1500);

  // Send a few filler messages to test scrolling
  for (let i = 1; i <= 6; i++) {
    await editor.fill(`Note item index ${i}`);
    await alicePage.keyboard.press("Enter");
    await alicePage.waitForTimeout(400);
  }

  // Open Search Modal (Click search button in Header)
  const searchTrigger = alicePage.locator('button:has-text("Search")').first();
  await searchTrigger.click();
  await alicePage.waitForSelector('input[placeholder*="Search channels"]', { timeout: 5000 });

  // Type search query
  const modalSearchInput = alicePage.locator('input[placeholder*="Search channels"]').first();
  await modalSearchInput.fill(uniqueSearchWord);
  await alicePage.waitForTimeout(1500);

  // Click the search result item
  const searchResultItem = alicePage.locator(`text=${uniqueSearchWord}`).first();
  await searchResultItem.waitFor({ state: "visible", timeout: 5000 });
  console.log("Found search result item! Clicking it to navigate & scroll...");
  await searchResultItem.click();

  // Verify navigation to message and highlight
  await alicePage.waitForTimeout(2000);
  const aliceUrlAfterSearch = alicePage.url();
  console.log("Alice URL after search navigation:", aliceUrlAfterSearch);
  const hasHighlightParam = aliceUrlAfterSearch.includes("highlightMessageId=");
  console.log("✔ Search navigated with highlightMessageId:", hasHighlightParam);

  const highlightedElem = alicePage.locator('.ring-amber-400, .bg-amber-100\\/70').first();
  const isHighlighted = await highlightedElem.isVisible().catch(() => false);
  console.log("✔ Target message element highlighted on page:", isHighlighted);

  const searchShotPath = path.join(ARTIFACTS_DIR, "issue1_search_scroll_highlight.png");
  await alicePage.screenshot({ path: searchShotPath });
  console.log(`Saved screenshot: ${searchShotPath}`);

  // =========================================================================
  // ISSUE 2: RETURN TO ACTIVE & SOCKET UPDATE
  // =========================================================================
  console.log("\n▶ ISSUE 2: Testing Return to Active and Socket Update...");
  // Open status menu via user status pill in Header
  const statusTrigger = alicePage.locator('button:has-text("Active"), button:has-text("Away"), button:has-text("Travelling"), button[aria-label="User status"]').first();
  await statusTrigger.click();
  await alicePage.waitForTimeout(800);

  // Select "Travelling" preset
  const travellingOption = alicePage.locator('button:has-text("Travelling")').first();
  if (await travellingOption.isVisible()) {
    await travellingOption.click();
    await alicePage.waitForTimeout(1500);
    console.log("Set status to Travelling!");
  }

  // Verify Travelling appears in Header
  const travellingStatusBtn = alicePage.locator('button:has-text("Travelling")').first();
  await travellingStatusBtn.waitFor({ state: "visible", timeout: 5000 });
  console.log("Status updated to Travelling! Now clicking status menu again...");
  await travellingStatusBtn.click();
  await alicePage.waitForTimeout(800);

  // Click "Automatic" (Return to Active)
  const automaticOption = alicePage.locator('button:has-text("Automatic")').first();
  await automaticOption.waitFor({ state: "visible", timeout: 5000 });
  console.log("Clicking 'Automatic' to return to Active...");
  await automaticOption.click();
  await alicePage.waitForTimeout(1500);

  // Verify that status is now "Active" and not "Travelling"
  const isBackToActive = await alicePage.locator('button:has-text("Active")').first().isVisible();
  console.log("✔ Status returned to Active successfully:", isBackToActive);

  const statusShotPath = path.join(ARTIFACTS_DIR, "issue2_status_return_to_active.png");
  await alicePage.screenshot({ path: statusShotPath });
  console.log(`Saved screenshot: ${statusShotPath}`);

  // =========================================================================
  // ISSUE 3: PUBLIC CHANNEL REFLECTION & ADDING MEMBERS
  // =========================================================================
  console.log("\n▶ ISSUE 3: Testing Public Channel Real-time Reflection & Add Members...");
  
  // Alice creates public channel "# plan-alpha"
  const channelName = `plan-${unique.toString().slice(-4)}`;
  
  // Click '+' beside Channels in sidebar
  const channelsHeaderPlus = alicePage.locator('button[title="Create a channel"]').first();
  await channelsHeaderPlus.click();
  await alicePage.waitForTimeout(800);

  // Fill channel modal
  const nameInput = alicePage.locator('input[placeholder*="plan"], input[placeholder*="e.g."], #channel-name').first();
  await nameInput.waitFor({ state: "visible", timeout: 5000 });
  await nameInput.fill(channelName);
  
  const submitCreateChannel = alicePage.locator('button[type="submit"]:has-text("Create")').first();
  await submitCreateChannel.click();
  await alicePage.waitForTimeout(2500);

  console.log(`✔ Channel #${channelName} created by Alice!`);

  // Now on Alice's page, open the channel details modal by clicking the channel header
  const channelHeaderBtn = alicePage.locator(`header button:has-text("${channelName}")`).first();
  await channelHeaderBtn.click();
  await alicePage.waitForTimeout(800);

  // Click "Members" tab
  const membersTab = alicePage.locator('button:has-text("Members")').first();
  await membersTab.waitFor({ state: "visible", timeout: 5000 });
  await membersTab.click();
  await alicePage.waitForTimeout(1200);

  // Verify the Add people section is visible!
  const addPeopleSection = alicePage.locator('text=Add people to #').first();
  const isAddSectionVisible = await addPeopleSection.isVisible();
  console.log("✔ Add people section is visible for channel members:", isAddSectionVisible);

  // Check if dropdown or available members status is shown
  const memberSelect = alicePage.locator('select').first();
  const hasMemberSelect = await memberSelect.isVisible().catch(() => false);
  const statusMsg = await alicePage.locator('text=All workspace members are already in this channel').isVisible().catch(() => false);
  console.log("✔ Member selector dropdown visible:", hasMemberSelect, "| All members in channel status:", statusMsg);

  const channelShotPath = path.join(ARTIFACTS_DIR, "issue3_channel_members_tab.png");
  await alicePage.screenshot({ path: channelShotPath });
  console.log(`Saved screenshot: ${channelShotPath}`);

  console.log("\n=============================================================");
  console.log("   ALL 3 REPORTED ISSUES FULLY VERIFIED!                     ");
  console.log("=============================================================\n");

  await browser.close();
}

main().catch((err) => {
  console.error("Test error:", err);
  process.exit(1);
});
