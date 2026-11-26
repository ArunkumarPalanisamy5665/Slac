import { webkit } from "playwright";

async function main() {
  const browser = await webkit.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 750 } });
  const page = await ctx.newPage();

  const unique = Date.now();
  await page.goto("http://localhost:3001/register");
  await page.waitForSelector('input[placeholder="Ada Lovelace"]');
  await page.fill('input[placeholder="Ada Lovelace"]', "Demo User");
  await page.fill('#email-input', `demo.${unique}@slac.test`);
  await page.fill('#password-input', "Password123!");
  await page.click('button[type="submit"]');

  await page.waitForSelector('button:has-text("Create Workspace")');
  await page.click('button:has-text("Create Workspace")');
  await page.fill('input[placeholder="e.g. Acme Corporation"]', `Workspace ${unique.toString().slice(-4)}`);
  await page.fill('input[placeholder="e.g. acme-corp"]', `ws-${unique.toString().slice(-4)}`);
  await page.click('button[type="submit"]:has-text("Create Workspace")');
  await page.waitForSelector('textarea, input[placeholder*="Message"]');

  // Open Emoji picker
  await page.click('button[title*="emoji"]');
  await page.waitForSelector('input[placeholder="Search emojis..."]');
  await page.waitForTimeout(500);
  await page.screenshot({
    path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/emoji-picker-showcase.png",
  });

  // Switch to GIF tab
  await page.click('button:has-text("GIFs")');
  await page.waitForSelector('input[placeholder="Search GIPHY GIFs..."]');
  await page.waitForSelector('div.grid-cols-2 button img', { timeout: 10000 });
  await page.waitForFunction(() => {
    const imgs = Array.from(document.querySelectorAll('div.grid-cols-2 button img')) as HTMLImageElement[];
    return imgs.length > 0 && imgs.some(img => img.naturalWidth > 0);
  }, { timeout: 8000 }).catch(() => {});
  await page.screenshot({
    path: "/Users/dreamstechnologies/.gemini/antigravity-ide/brain/2dbecbbe-7362-4426-8d18-f1bd0259ad7b/gif-picker-showcase.png",
  });

  console.log("Screenshots captured successfully!");
  await browser.close();
}

main().catch(console.error);
