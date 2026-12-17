import { chromium } from "playwright";

const results = [];
function report(label, ok, extra = "") {
  const line = `${ok ? "PASS" : "FAIL"}: ${label}${extra ? " — " + extra : ""}`;
  results.push(line);
  console.log(line);
}

const browser = await chromium.launch();

async function signIn(page, context) {
  await page.waitForSelector("text=Sign in with Google");
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    page.click("text=Sign in with Google"),
  ]);
  await popup.waitForLoadState();
  const addAccount = popup.locator("text=Add new account").first();
  if (await addAccount.isVisible({ timeout: 10000 }).catch(() => false)) await addAccount.click();
  await popup.waitForSelector("text=Auto-generate user information");
  await popup.click("text=Auto-generate user information");
  await popup.click('button:has-text("Sign in with Google.com")');
  await popup.waitForEvent("close").catch(() => {});
}

// ============================================================
// Catalog page: now requires auth (owned counts + add actions touch
// Firestore), filters, pagination, the interactive card tile, and the
// detail popout.
// ============================================================
{
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR:", String(e)));

  await page.goto("http://localhost:3000/catalog");
  const signInPromptVisible = await page
    .waitForSelector("text=Sign in with Google", { timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  report("Catalog page requires sign-in (shows the sign-in screen first)", signInPromptVisible);

  await signIn(page, context);
  await page.waitForSelector("text=Card catalog");

  const initialCountText = await page.locator("text=/\\d+ cards?/").first().innerText();
  const initialCount = parseInt(initialCountText, 10);
  report("Catalog page loads with all cards after signing in", initialCount > 1000, `shown count: ${initialCount}`);

  // Filter by rarity (Common no longer exists in the catalog — use R).
  await page.locator("select").nth(0).selectOption({ label: "R" });
  await page.waitForTimeout(300);
  const rCountText = await page.locator("text=/\\d+ cards?/").first().innerText();
  const rCount = parseInt(rCountText, 10);
  report("Rarity filter narrows results", rCount > 0 && rCount < initialCount, `R count: ${rCount}`);

  // Add a set filter on top.
  await page.locator("select").nth(1).selectOption({ label: "OP09" });
  await page.waitForTimeout(300);
  const combinedCountText = await page.locator("text=/\\d+ cards?/").first().innerText();
  const combinedCount = parseInt(combinedCountText, 10);
  report(
    "Rarity + set filters combine (AND, not OR)",
    combinedCount > 0 && combinedCount <= rCount,
    `R+OP09 count: ${combinedCount}`
  );

  // Subtype multi-select: search, pick one, confirm it narrows and shows a chip.
  await page.click('input[placeholder="Subtype"]');
  await page.fill('input[placeholder="Subtype"]', "Straw Hat");
  await page.waitForTimeout(200);
  const subtypeOption = page.locator("label", { hasText: "Straw Hat Crew" }).first();
  const subtypeOptionVisible = await subtypeOption.isVisible().catch(() => false);
  report("Subtype filter is searchable", subtypeOptionVisible);
  if (subtypeOptionVisible) {
    await subtypeOption.click();
    await page.waitForTimeout(300);
    const chipVisible = await page.locator("button", { hasText: "Straw Hat Crew" }).first().isVisible();
    report("Selecting a subtype shows it as a removable chip", chipVisible);
  }

  // The multi-select dropdown stays open after picking an option (by
  // design, for picking several) — close it before continuing.
  await page.click("h1");

  // Clear filters.
  await page.click('button:has-text("Clear")');
  await page.waitForTimeout(300);
  const clearedCountText = await page.locator("text=/\\d+ cards?/").first().innerText();
  const clearedCount = parseInt(clearedCountText, 10);
  report("Clear resets filters back to full catalog", clearedCount === initialCount);

  // Pagination: initial render should be capped; scrolling down loads more.
  const cardTilesBefore = await page.locator("img[loading='lazy']").count();
  report("Catalog paginates instead of rendering all cards at once", cardTilesBefore < initialCount, `rendered ${cardTilesBefore} of ${initialCount}`);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const loadedMore = await page
    .waitForFunction((n) => document.querySelectorAll("img[loading='lazy']").length > n, cardTilesBefore, { timeout: 1000 })
    .then(() => true)
    .catch(() => false);
  report("Scrolling to the bottom loads more cards within 1 second", loadedMore);
  await page.evaluate(() => window.scrollTo(0, 0));

  // --- Card tile: the heart icon must not open the popout; clicking elsewhere does ---
  // Use the popout's "Close" button as the unambiguous open/closed signal.
  const popoutCloseButton = page.locator('button:has-text("Close")');

  const firstTile = page.locator("img[loading='lazy']").first().locator("..");
  await firstTile.locator('button[aria-label="Add to Wishlist"]').click();
  await page.waitForTimeout(300);
  const popoutOpenedByButton = await popoutCloseButton.isVisible().catch(() => false);
  report("Clicking the heart icon on a tile does not open the popout", !popoutOpenedByButton);
  const addedToast = await page
    .waitForSelector("text=/Added .* to Wishlist\\./", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Clicking the heart icon on a tile shows a confirmation toast", addedToast);

  // Clicking the tile image (not a button) should open the popout.
  await page.locator("img[loading='lazy']").first().click();
  const popoutOpened = await popoutCloseButton.waitFor({ timeout: 5000 }).then(() => true).catch(() => false);
  report("Clicking the card (not a button) opens the detail popout", popoutOpened);

  if (popoutOpened) {
    const hasEffectOrFields = await page.locator("text=Cost").first().isVisible().catch(() => false);
    report("Popout shows card detail fields", hasEffectOrFields);

    // Outside click closes it.
    await page.mouse.click(5, 5);
    await page.waitForTimeout(300);
    const closedByOutsideClick = !(await popoutCloseButton.isVisible().catch(() => false));
    report("Clicking outside the popout closes it", closedByOutsideClick);

    // Reopen and close with Escape.
    await page.locator("img[loading='lazy']").first().click();
    await popoutCloseButton.waitFor();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    const closedByEscape = !(await popoutCloseButton.isVisible().catch(() => false));
    report("Escape closes the popout", closedByEscape);
  }

  await context.close();
}

// The Search cards modal (and its filters) was removed along with the
// Search cards feature itself.

await browser.close();

console.log("\n=== SUMMARY ===");
for (const line of results) console.log(line);
const failed = results.filter((r) => r.startsWith("FAIL"));
if (failed.length) {
  console.log(`\n${failed.length} FAILED check(s).`);
  process.exit(1);
} else {
  console.log("\nAll checks passed.");
}
