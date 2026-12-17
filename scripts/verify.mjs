// Run with: npx tsx scripts/verify.mjs (plain node can't import the .ts helper below)
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { hasVersionTag } from "../lib/printings.ts";

const results = [];
function report(label, ok, extra = "") {
  const line = `${ok ? "PASS" : "FAIL"}: ${label}${extra ? " — " + extra : ""}`;
  results.push(line);
  console.log(line);
}

const browser = await chromium.launch();

async function freshSignedInPage(context) {
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log("PAGE ERROR:", String(e)));
  await page.goto("http://localhost:3000");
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
  await page.waitForSelector("text=Ynotlist");
  return page;
}

async function pasteGeneratedImage(page, { width = 1600, height = 1200, format = "image/png" } = {}) {
  await page.evaluate(
    async ({ width, height, format }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      // Noisy content so compression actually has work to do (a flat color
      // compresses trivially and wouldn't exercise the quality-stepdown loop).
      const imageData = ctx.createImageData(width, height);
      for (let i = 0; i < imageData.data.length; i++) {
        imageData.data[i] = Math.floor(Math.random() * 256);
      }
      // Keep alpha opaque.
      for (let i = 3; i < imageData.data.length; i += 4) imageData.data[i] = 255;
      ctx.putImageData(imageData, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, format));
      const file = new File([blob], "test.png", { type: format });
      const dt = new DataTransfer();
      dt.items.add(file);
      const event = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
      window.dispatchEvent(event);
    },
    { width, height, format }
  );
}

// Compression runs in the background after the modal opens; Save (and Enter)
// is a no-op until it finishes, so always wait for the button to be enabled
// before triggering save.
async function waitForSaveEnabled(page) {
  await page.waitForFunction(() => {
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent === "Save");
    return btn && !btn.disabled;
  }, { timeout: 20000 });
}

async function fillQuickAddFields(page, { name } = {}) {
  await page.waitForSelector('button:has-text("Save")');
  if (name) {
    await page.fill('label:has-text("Name") input[placeholder="Optional"]', name);
  }
}

// The Save button's own text changes to "Saving…" mid-save, so waiting for
// `button:has-text("Save")` to detach is a false signal — it stops matching
// the instant the label changes, well before the Firestore write actually
// resolves and the modal unmounts. Wait for the modal heading instead, which
// never changes text during the save.
async function waitForModalClosed(page) {
  await page.waitForSelector('h2:has-text("Add card"), h2:has-text("Edit card")', {
    state: "detached",
    timeout: 30000,
  });
}

async function saveAndWaitClosed(page) {
  await waitForSaveEnabled(page);
  await page.keyboard.press("Enter");
  await waitForModalClosed(page);
}

async function getFirstCardImageInfo(page) {
  return page.evaluate(async () => {
    const img = document.querySelector('img[alt]:not([alt="Card preview"])');
    if (!img) return null;
    const src = img.currentSrc || img.src;
    const match = /^data:(image\/[a-z]+);base64,(.*)$/.exec(src);
    if (!match) return { src, mimeType: null, base64Length: null, width: null, height: null };
    const [, mimeType, base64] = match;
    const dims = await new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve({ width: probe.naturalWidth, height: probe.naturalHeight });
      probe.onerror = () => resolve({ width: null, height: null });
      probe.src = src;
    });
    return { mimeType, base64Length: base64.length, ...dims };
  });
}

// ============================================================
// Group A: one continuous session (like a real user) covering compression,
// stats, search, sort, edit, delete, the copies floor, and refresh
// persistence — all in the order a real user would actually hit them.
// ============================================================
{
  const context = await browser.newContext();
  const page = await freshSignedInPage(context);

  // --- Compression: a large, noisy image to actually exercise resize + quality stepdown ---
  await pasteGeneratedImage(page, { width: 1600, height: 1200, format: "image/png" });
  await fillQuickAddFields(page, { name: "Compression Test" });
  await saveAndWaitClosed(page);
  await page.waitForSelector("text=Compression Test");
  const info = await getFirstCardImageInfo(page);
  console.log("Compression test image info:", info);

  const dimOk = info && info.width <= 600 && info.height <= 600;
  report("Saved image max dimension <= 600px", dimOk, `width=${info?.width}, height=${info?.height}`);

  const approxBytes = info ? Math.ceil((info.base64Length * 3) / 4) : null;
  const sizeOk = approxBytes !== null && approxBytes < 100 * 1024;
  report("Saved image under 100KB", sizeOk, `approxBytes=${approxBytes}`);

  // --- Two more small cards for search/stats ---
  await pasteGeneratedImage(page, { width: 400, height: 400 });
  await fillQuickAddFields(page, { name: "Alpha Card" });
  await saveAndWaitClosed(page);

  await pasteGeneratedImage(page, { width: 400, height: 400 });
  await fillQuickAddFields(page, { name: "Beta Card" });
  await saveAndWaitClosed(page);

  await page.waitForSelector("text=Alpha Card");
  await page.waitForSelector("text=Beta Card");

  // --- Stats: 3 active cards, each copiesWanted=1/copiesAcquired=0 -> remaining=1 each.
  const statsText = await page.locator("text=copies needed").first().locator("..").innerText();
  report("Per-tab stats show correct totals", statsText.includes("3"), statsText.replace(/\s+/g, " "));

  // --- Search ---
  await page.fill('input[placeholder="Search by name or number"]', "Alpha");
  const alphaVisible = await page.locator("text=Alpha Card").isVisible();
  const betaHidden = !(await page.locator("text=Beta Card").isVisible().catch(() => false));
  report("Search filters to matching card by name", alphaVisible && betaHidden);
  await page.fill('input[placeholder="Search by name or number"]', "");
  await page.waitForSelector("text=Beta Card");

  // --- Edit ---
  const alphaCard = page.locator("div.flex.flex-col.overflow-hidden", { hasText: "Alpha Card" }).first();
  await alphaCard.locator('button:has-text("Edit")').click();
  await page.waitForSelector('button:has-text("Save")');
  await page.fill('label:has-text("Name") input[placeholder="Optional"]', "Alpha Card Renamed");
  await page.keyboard.press("Enter");
  await waitForModalClosed(page);
  const renamedVisible = await page
    .waitForSelector("text=Alpha Card Renamed", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Edit updates and persists card fields", renamedVisible);

  // --- Delete with confirmation ---
  const betaCard = page.locator("div.flex.flex-col.overflow-hidden", { hasText: "Beta Card" }).first();
  await betaCard.locator('button:has-text("Delete")').click();
  const confirmDialogVisible = await page
    .waitForSelector("text=Delete this card?", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Delete opens a confirmation dialog before deleting", confirmDialogVisible);
  await page.click('button:has-text("Cancel")');
  const stillThereAfterCancel = await page.locator("text=Beta Card").isVisible();
  report("Cancel on delete confirmation keeps the card", stillThereAfterCancel);
  await betaCard.locator('button:has-text("Delete")').click();
  await page.waitForSelector("text=Delete this card?");
  await page.click('.fixed button:has-text("Delete")');
  const goneAfterConfirm = await page
    .waitForSelector("text=Beta Card", { state: "detached", timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Confirming delete removes the card", goneAfterConfirm);

  // --- +/- floor: remaining can't go below 1 via the copies-wanted stepper ---
  // Scope everything to the Alpha Card Renamed tile specifically to avoid
  // ambiguity with the still-present Compression Test card.
  const renamedCard = page.locator("div.flex.flex-col.overflow-hidden", { hasText: "Alpha Card Renamed" }).first();
  // Bump copiesWanted to 3 via "+" so there's headroom (wanted=3, acquired=0).
  const plusBtn = renamedCard.locator('button[aria-label="Increase copies wanted"]');
  await plusBtn.click();
  await page.waitForTimeout(300);
  await plusBtn.click();
  await page.waitForTimeout(300);
  // Use the amount picker + Add to acquire 2 copies -> acquired=2, remaining = 3-2 = 1.
  await renamedCard.locator('button[aria-label="Increase amount"]').click();
  await page.waitForTimeout(150);
  await renamedCard.locator('button:has-text("Add")').click();
  await page.waitForTimeout(400);
  // Now remaining should be 1. Try to decrement copiesWanted via "-" repeatedly;
  // it must not be able to push remaining below 1 (i.e. copiesWanted must not go below 3).
  const minusBtn = renamedCard.locator('button[aria-label="Decrease copies wanted"]');
  for (let i = 0; i < 4; i++) {
    await minusBtn.click().catch(() => {});
    await page.waitForTimeout(300);
  }
  const badgeText = await minusBtn.locator("..").locator("input").inputValue();
  report(
    "+/- control can't push remaining below 1",
    badgeText.trim() === "1",
    `badge shows "${badgeText.trim()}" (expected "1")`
  );

  // --- Refresh persistence ---
  await page.reload();
  const staysSignedIn = await page
    .waitForSelector("text=Ynotlist", { timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  const cardStillThere = await page
    .waitForSelector("text=Compression Test", { timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  report("Session persists across refresh (no re-login prompt)", staysSignedIn);
  report("Cards are still there after a refresh", cardStillThere);

  await context.close();
}

// Group B (Search cards) was removed along with the Search cards feature
// itself — there's no panel to search the catalog and prefill Quick Add
// from it anymore. Plain image paste is still covered by Group A.

// ============================================================
// Group C: WebP -> JPEG fallback when the browser can't really encode WebP.
// Kept in its own context since it needs a canvas.toBlob mock.
// ============================================================
{
  const context = await browser.newContext();
  // Simulate Safari's bug: canvas.toBlob("image/webp") silently returns a PNG blob.
  await context.addInitScript(() => {
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
      if (type === "image/webp") {
        return originalToBlob.call(this, (blob) => {
          if (!blob) return callback(blob);
          // Re-wrap with a PNG mime type, exactly like the Safari quirk.
          blob.arrayBuffer().then((buf) => {
            callback(new Blob([buf], { type: "image/png" }));
          });
        }, "image/png");
      }
      return originalToBlob.call(this, callback, type, quality);
    };
  });
  const page = await freshSignedInPage(context);
  await pasteGeneratedImage(page, { width: 1600, height: 1200, format: "image/png" });
  await fillQuickAddFields(page, { name: "Fallback Test" });
  await saveAndWaitClosed(page);
  await page.waitForSelector("text=Fallback Test");
  const info = await getFirstCardImageInfo(page);
  console.log("Fallback test image info:", info);
  report(
    "Falls back to real JPEG when WebP encoding is unavailable, and saves the real mime type",
    info?.mimeType === "image/jpeg",
    `mimeType=${info?.mimeType}`
  );
  await context.close();
}

// ============================================================
// Group D: Sync missing SR/SEC cards to Missing Playables. Runs the real,
// full sync against a fresh account (nothing owned yet, so everything
// starts with owned=0 and wants the full TARGET_OWNED_COPIES=4). Writes
// use the catalog imageUrl directly (no fetch/compress), so this should be
// much faster than the old embedded-base64 version.
// ============================================================
{
  // Mirrors lib/catalog.ts's getCanonicalSrSecCards: one per card number
  // that has a base printing (no version tag). Numbers without one show as
  // "No base version" in the preview and aren't counted. This is the
  // "everything, both blocks off" expectation.
  const catalogCards = JSON.parse(readFileSync("data/cards.json", "utf8"));
  const expectedCount = new Set(
    catalogCards
      .filter((c) => (c.rarity === "SR" || c.rarity === "SEC") && !hasVersionTag(c.name))
      .map((c) => c.cardNumber)
  ).size;
  const TARGET_OWNED_COPIES = 4;
  const expectedTotalCopies = expectedCount * TARGET_OWNED_COPIES;

  const context = await browser.newContext();
  const page = await freshSignedInPage(context);

  await page.click("text=Missing Playables");
  const syncButton = page.locator('button:has-text("Sync missing SR/SEC cards")');
  report("Sync button appears on the Missing Playables tab", await syncButton.isVisible());

  await page.click("text=Wishlist");
  const syncHiddenElsewhere = !(await page
    .locator('button:has-text("Sync missing SR/SEC cards")')
    .isVisible()
    .catch(() => false));
  report("Sync button does not appear on other tabs", syncHiddenElsewhere);
  await page.click("text=Missing Playables");

  // Clicking Sync goes straight to the set picker.
  await syncButton.click();
  const pickerVisible = await page
    .waitForSelector("text=Sync missing SR/SEC", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Clicking Sync opens the set picker", pickerVisible);

  const pickerModal = page.locator(".fixed", { hasText: "Sync missing SR/SEC" });

  // Both block toggles are ON (excluding) by default, and visibly so.
  const block1Btn = pickerModal.locator('button:has-text("Exclude Block 1")');
  const block2Btn = pickerModal.locator('button:has-text("Exclude Block 2")');
  const bothBlocksOnByDefault =
    (await block1Btn.getAttribute("aria-pressed")) === "true" &&
    (await block2Btn.getAttribute("aria-pressed")) === "true";
  report("Both block toggles are ON by default", bothBlocksOnByDefault);

  // With both blocks on, the default view should be smaller than the full
  // unblocked total (some cards are hidden).
  const pickerCardsTextBlocked = await pickerModal.locator("text=/\\d+ cards?$/").first().innerText();
  const pickerCardsBlocked = parseInt(pickerCardsTextBlocked, 10);
  report(
    "With both blocks on, the picker shows fewer cards than the full total",
    pickerCardsBlocked < expectedCount,
    `shown=${pickerCardsBlocked}, full=${expectedCount}`
  );

  // Turn both blocks off: totals should now match the full expectation,
  // and every set (including the historically-excluded ones) should be
  // listed under its own code rather than hidden or re-grouped.
  await block1Btn.click();
  await block2Btn.click();
  await page.waitForTimeout(300);

  const pickerCardsText = await pickerModal.locator("text=/\\d+ cards?$/").first().innerText();
  const pickerCards = parseInt(pickerCardsText, 10);
  report(
    "With both blocks off, the picker shows the full expected card count",
    pickerCards === expectedCount,
    `shown=${pickerCards}, expected=${expectedCount}`
  );

  const pickerCopiesText = await pickerModal.locator("text=/\\d+ copies$/").first().innerText();
  const pickerCopies = parseInt(pickerCopiesText, 10);
  report(
    "With both blocks off, totals include every needed copy (owning 0 of everything)",
    pickerCopies === expectedTotalCopies,
    `shown=${pickerCopies}, expected=${expectedTotalCopies}`
  );

  const pickerText = await pickerModal.innerText();
  const blockSets = [
    "OP01", "OP02", "OP03", "OP04", "OP05", "OP06", "OP07", "OP08", "EB01",
    ...Array.from({ length: 14 }, (_, i) => `ST${String(i + 1).padStart(2, "0")}`),
  ];
  const mentionsBlockSets = blockSets.some((set) => new RegExp(`\\b${set}\\b`).test(pickerText));
  report(
    "With both blocks off, Block 1/2 sets appear under their own codes when present in the data",
    mentionsBlockSets,
    mentionsBlockSets ? "found at least one" : "none found in data — check data/cards.json coverage"
  );

  // Cancel from the picker first: nothing should be added.
  await pickerModal.locator('button:has-text("Cancel")').click();
  await page.waitForTimeout(300);
  const cardsAfterCancel = await page.locator("p.truncate.text-sm.font-medium").count();
  report("Cancel from the set picker adds nothing", cardsAfterCancel === 0, `count=${cardsAfterCancel}`);

  // Now actually run it: reopen, turn both blocks off again (fresh picker
  // state), go to preview with everything checked, confirm.
  await syncButton.click();
  await page.waitForSelector("text=Sync missing SR/SEC");
  await pickerModal.locator('button:has-text("Exclude Block 1")').click();
  await pickerModal.locator('button:has-text("Exclude Block 2")').click();
  await page.waitForTimeout(300);
  await page.click('.fixed button:has-text("Next")');
  await page.waitForSelector("text=Sync preview");

  const shownCountText = await page.locator("text=/\\d+ cards? to add/").first().innerText();
  const shownCount = parseInt(shownCountText, 10);
  report(
    "Preview carries over the full card count from the picker",
    shownCount === expectedCount,
    `shown=${shownCount}, expected=${expectedCount}`
  );

  await page.click(`.fixed button:has-text("Add ${expectedCount} card")`);

  // Wait for the button to go back to its idle label, which only happens
  // once the whole (parallel) write batch has finished.
  await page.waitForSelector('button:has-text("Sync missing SR/SEC cards")', { timeout: 5 * 60 * 1000 });
  const addedToast = await page
    .waitForSelector(`text=/Added \\d+ of ${expectedCount} cards? to Missing Playables\\./`, { timeout: 10000 })
    .then((el) => el.innerText())
    .catch(() => null);
  report("Sync completion toast reports progress against the expected total", !!addedToast, addedToast ?? "no toast seen");

  const cardsAfterSync = await page.locator("p.truncate.text-sm.font-medium").count();
  report(
    "Grid shows cards after sync (close to expectedCount; a handful of writes may legitimately fail)",
    cardsAfterSync > expectedCount * 0.8,
    `count=${cardsAfterSync}, expected~${expectedCount}`
  );

  // Re-running should find nothing left to add (idempotency) — every synced
  // card is now owned at copiesWanted=4/copiesAcquired=0, but still present
  // as an active Missing Playables entry, which the dedup guard treats as "already
  // queued" regardless of acquired count.
  await syncButton.click();
  const nothingToAddToast = await page
    .waitForSelector("text=Missing Playables is already up to date", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Re-running Sync after completion finds nothing left to add (no duplicates)", nothingToAddToast);

  const cardsAfterRerun = await page.locator("p.truncate.text-sm.font-medium").count();
  report("Re-running Sync does not create duplicate cards", cardsAfterRerun === cardsAfterSync, `before=${cardsAfterSync}, after=${cardsAfterRerun}`);

  await context.close();
}

// ============================================================
// Group E: Missing Playables' interactions. The top-right +/- only adjusts
// how many copies are wanted (same control as Wishlist, no effect on
// Completed). The amount picker + Add button is the only way to move
// copies to Completed: it shrinks (or deletes, if the need hits 0) the
// Missing Playables doc and merges the acquired amount into a separate,
// uncapped Completed card for that card number. Undo must reverse both
// halves.
// ============================================================
{
  const context = await browser.newContext();
  const page = await freshSignedInPage(context);

  // Create a card directly in Missing Playables with copiesWanted=3 (so
  // remaining=3 to exercise the amount picker's max clamp).
  await pasteGeneratedImage(page, { width: 300, height: 300 });
  await page.waitForSelector('button:has-text("Save")');
  await page.selectOption("select", { label: "Missing Playables" });
  await page.fill('label:has-text("Name") input[placeholder="Optional"]', "Picker Test");
  const copiesInput = page.locator('label:has-text("Copies wanted") input');
  await copiesInput.fill("3");
  await copiesInput.press("Enter");
  await saveAndWaitClosed(page);
  await page.click("text=Missing Playables");
  await page.waitForSelector("text=Picker Test");

  const tile = page.locator("div.flex.flex-col.overflow-hidden", { hasText: "Picker Test" }).first();

  // There's no "Got one" button anywhere now — moving copies to Completed
  // is only done via the amount picker + Add button.
  const noGotOne = !(await tile.locator('button:has-text("Got one")').isVisible().catch(() => false));
  report("Missing Playables shows no Got one button (replaced by the amount picker)", noGotOne);

  // Top-right +/-: only adjusts how many are wanted, never touches Completed.
  const wantedBadge = tile.locator('button[aria-label="Increase copies wanted"]').locator("..").locator("input");
  await tile.locator('button[aria-label="Increase copies wanted"]').click();
  await page.waitForTimeout(300);
  const wantedAfterIncrease = (await wantedBadge.inputValue()).trim();
  report("Top-right + increases how many are wanted (3 -> 4)", wantedAfterIncrease === "4", `shown=${wantedAfterIncrease}`);
  const noCompletedEffectFromStepper = !(await page
    .locator("text=/moved to Completed|Added .* to Completed/")
    .isVisible({ timeout: 500 })
    .catch(() => false));
  report("Top-right +/- never moves anything to Completed", noCompletedEffectFromStepper);
  await tile.locator('button[aria-label="Decrease copies wanted"]').click();
  await page.waitForTimeout(300);
  const wantedAfterDecrease = (await wantedBadge.inputValue()).trim();
  report("Top-right - decreases how many are wanted (4 -> 3)", wantedAfterDecrease === "3", `shown=${wantedAfterDecrease}`);

  // Amount picker: default 1, floor at 1, and no longer capped at "copies
  // still needed" — you can add more than currently wanted. The number
  // can be clicked and typed over.
  const amountValue = tile.locator('button[aria-label="Increase amount"]').locator("..").locator("input");
  const decreaseAmount = tile.locator('button[aria-label="Decrease amount"]');
  const increaseAmount = tile.locator('button[aria-label="Increase amount"]');
  const defaultAmount = (await amountValue.inputValue()).trim();
  report("Amount picker defaults to 1", defaultAmount === "1", `shown=${defaultAmount}`);

  await decreaseAmount.click();
  await page.waitForTimeout(150);
  const minAmount = (await amountValue.inputValue()).trim();
  report("Amount picker cannot go below 1", minAmount === "1", `shown=${minAmount}`);

  for (let i = 0; i < 5; i++) await increaseAmount.click();
  await page.waitForTimeout(150);
  const aboveNeededAmount = (await amountValue.inputValue()).trim();
  report(
    "Amount picker is no longer capped at copies still needed (3) — reaches 6",
    aboveNeededAmount === "6",
    `shown=${aboveNeededAmount}`
  );

  // Click the number to edit it directly, type a value, commit with Enter.
  await amountValue.click();
  await amountValue.fill("3");
  await amountValue.press("Enter");
  await page.waitForTimeout(150);
  const typedAmount = (await amountValue.inputValue()).trim();
  report("Clicking the amount and typing a value commits on Enter", typedAmount === "3", `shown=${typedAmount}`);

  // Add 3: card should complete (remaining 3 -> 0), with an undo toast.
  await tile.locator('button:has-text("Add")').click();
  const completedToast = await page
    .waitForSelector("text=Picker Test moved to Completed.", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Add button adds the full chosen amount and completes the card", completedToast);
  const tileGoneFromMissingPlayables = await tile.isVisible({ timeout: 2000 }).catch(() => false);
  report("Completed card leaves Missing Playables", !tileGoneFromMissingPlayables);

  // The 3 copies should now live as a separate, uncapped Completed card
  // (not a converted version of the Missing Playables doc).
  await page.click("text=Completed");
  const completedTileVisible = await page
    .waitForSelector("text=Picker Test", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("A separate Completed card appears with the acquired copies", completedTileVisible);

  // Undo: card should come back with remaining=3 (owned restored exactly),
  // and the Completed card created above should be removed again.
  await page.click("text=Undo");
  await page.waitForTimeout(500);
  await page.click("text=Completed");
  const completedTileGoneAfterUndo = await page
    .locator("text=Picker Test")
    .isVisible({ timeout: 2000 })
    .catch(() => false);
  report("Undo removes the Completed card created by Add", !completedTileGoneAfterUndo);
  await page.click("text=Missing Playables");
  const restoredTile = page.locator("div.flex.flex-col.overflow-hidden", { hasText: "Picker Test" }).first();
  const restoredWanted = await restoredTile
    .locator('button[aria-label="Increase copies wanted"]')
    .locator("..")
    .locator("input")
    .inputValue();
  report("Undo restores the exact previous owned count (remaining back to 3)", restoredWanted.trim() === "3", `shown=${restoredWanted.trim()}`);

  // Partial add: default amount (1) + Add -> remaining 3 -> 2, card stays
  // active in Missing Playables, and a new Completed card appears with 1 copy.
  await restoredTile.locator('button:has-text("Add")').click();
  await page.waitForTimeout(400);
  const stillActiveAfterPartialAdd = await page.locator("text=Picker Test").isVisible().catch(() => false);
  report("Adding fewer than the full amount keeps the card active in Missing Playables", stillActiveAfterPartialAdd);
  const partialAddToast = await page
    .waitForSelector("text=/Added 1 copy to Completed\\./", { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  report("Partial add shows a distinct toast (not a 'moved to Completed' toast)", partialAddToast);

  const restoredTile2 = page.locator("div.flex.flex-col.overflow-hidden", { hasText: "Picker Test" }).first();
  const wantedAfterPartialAdd = await restoredTile2
    .locator('button[aria-label="Increase copies wanted"]')
    .locator("..")
    .locator("input")
    .inputValue();
  report("Partial add reduces remaining by exactly the amount added (3 -> 2)", wantedAfterPartialAdd.trim() === "2", `shown=${wantedAfterPartialAdd.trim()}`);

  // Undo the partial add: remaining back to 3, and the Completed entry
  // created by this add (not merged, since none existed) should be removed.
  await page.click("text=Undo");
  await page.waitForTimeout(500);
  const restoredTile3 = page.locator("div.flex.flex-col.overflow-hidden", { hasText: "Picker Test" }).first();
  const wantedAfterUndo = await restoredTile3
    .locator('button[aria-label="Increase copies wanted"]')
    .locator("..")
    .locator("input")
    .inputValue();
  report(
    "Undo after a partial add restores remaining by exactly the amount added, not the whole original need",
    wantedAfterUndo.trim() === "3",
    `shown=${wantedAfterUndo.trim()}`
  );

  await context.close();
}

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
