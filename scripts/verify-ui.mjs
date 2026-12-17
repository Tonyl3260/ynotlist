/**
 * Browser checks for the whole UI, against the local emulators with fake
 * cards. Start the emulators and the app with NEXT_PUBLIC_USE_EMULATOR=1,
 * then: BASE_URL=http://localhost:3000 node scripts/verify-ui.mjs
 */
import { BASE_URL, catalog, savedFrom, seedCards, startSession } from "./emulator-session.mjs";

const { browser, page, errors, uid } = await startSession({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(8000);
let failed = 0;

async function check(name, run) {
  try {
    await run();
    console.log(`PASS ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(e.message ?? e).split("\n").slice(0, 3).join(" ")}`);
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(300);
  }
}
function equal(actual, expected, what = "value") {
  if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`);
}
async function until(read, expected, what) {
  for (let i = 0; i < 40; i++) {
    if ((await read()) === expected) return;
    await page.waitForTimeout(100);
  }
  equal(await read(), expected, what);
}

// Next keeps visited pages mounted but hidden, so only look at visible tiles.
const tiles = page.locator("article.tile:visible");
const tile = (name) => tiles.filter({ has: page.getByRole("button", { name, exact: true }) });
const dialog = page.getByRole("dialog");
const toast = (text) => page.getByRole("status").getByText(text).last();
const navCount = async (label) =>
  Number((await page.getByRole("navigation", { name: "Pages" }).first().getByRole("link", { name: label }).innerText()).match(/\d+/)?.[0]);
const closeDialog = async () => {
  await dialog.getByRole("button", { name: "Close" }).click();
  await dialog.waitFor({ state: "detached" });
};
const go = async (label, heading = label) => {
  await page.getByRole("navigation", { name: "Pages" }).first().getByRole("link", { name: label }).click();
  await page.getByRole("heading", { level: 1, name: heading }).waitFor();
};

// A card with several versions, and SR/SEC cards to own and need.
const bases = catalog.filter((c) => !c.isAltArt && c.rarity !== "L" && c.productId && c.marketPrice !== null);
const uniqueBases = [...new Map(bases.map((c) => [c.cardNumber, c])).values()];
const manyVersions = catalog.find((c) => c.cardNumber === "OP05-119" && c.productId);
const [needA, needB, needC, ownA] = uniqueBases.slice(-4);

await seedCards(uid, [
  savedFrom(manyVersions, { name: "Versions card", copiesWanted: 1 }),
  savedFrom(uniqueBases[0], { name: "Wish two", copiesWanted: 2 }),
  savedFrom(uniqueBases[1], { name: "Delete me", copiesWanted: 1 }),
  savedFrom(needA, { name: "Need three", section: "playables", copiesWanted: 3 }),
  savedFrom(needB, { name: "Need one", section: "playables", copiesWanted: 1 }),
  savedFrom(needC, { name: "Need four", section: "playables", copiesWanted: 4 }),
  ...uniqueBases.slice(10, 14).map((c) => savedFrom(c, { status: "completed", copiesAcquired: 4 })),
  savedFrom(ownA, { name: "Own four", status: "completed", copiesWanted: 4, copiesAcquired: 4 }),
  // No number or catalog match.
  { section: "aa_wishlist", status: "active", name: "Bare card", copiesWanted: 1, copiesAcquired: 0, imageUrl: "/favicon.ico" },
]);
await tile("Wish two").waitFor();

// ---------- Wishlist ----------
await check("Wishlist totals use price x copies still needed", async () => {
  const total = manyVersions.marketPrice + uniqueBases[0].marketPrice * 2 + (uniqueBases[1].marketPrice ?? 0);
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(total);
  await page.getByText(money, { exact: true }).waitFor();
  await page.getByText("to finish, 1 unpriced").waitFor();
});

await check("+ and - change copies needed, and 0 removes the card with Undo", async () => {
  const t = tile("Wish two");
  const box = t.getByRole("textbox", { name: "Copies needed" });
  await t.hover();
  await t.getByRole("button", { name: "Increase copies needed" }).click();
  await until(() => box.inputValue(), "3", "needed");
  for (const n of ["2", "1"]) {
    await t.getByRole("button", { name: "Decrease copies needed" }).click();
    await until(() => box.inputValue(), n, "needed");
  }
  await t.getByRole("button", { name: "Decrease copies needed" }).click();
  await toast("Wish two removed from Wishlist.").waitFor();
  equal(await t.count(), 0, "tile still on Wishlist");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await t.waitFor();
});

await check("Typed quantity: Enter saves, Esc and empty restore, letters ignored", async () => {
  const box = tile("Wish two").getByRole("textbox", { name: "Copies needed" });
  await box.click();
  await page.keyboard.type("5a");
  await page.keyboard.press("Enter");
  await until(() => box.inputValue(), "5");
  await box.click();
  await page.keyboard.type("9");
  await page.keyboard.press("Escape");
  equal(await box.inputValue(), "5");
  await box.fill("");
  await box.blur();
  equal(await box.inputValue(), "5");
  equal(await dialog.count(), 0, "open dialogs");
  await box.fill("2");
  await box.press("Enter");
  await until(() => box.inputValue(), "2");
});

await check("Got 1 adds a copy; finishing moves it to Completed; Undo brings it back", async () => {
  const t = tile("Wish two");
  await t.getByRole("button", { name: /^Add 1:/ }).click();
  await toast("Added 1 copy to Completed.").waitFor();
  await until(() => t.getByRole("textbox", { name: "Copies needed" }).inputValue(), "1");
  await t.getByRole("button", { name: /^Add 1:/ }).click();
  await toast("Wish two moved to Completed.").waitFor();
  equal(await t.count(), 0, "tile still on Wishlist");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await t.waitFor();
});

await check("Popout: live controls, versions, back to my card, Esc closes", async () => {
  await page.getByRole("button", { name: "Versions card", exact: true }).click();
  await dialog.getByRole("button", { name: "Increase copies needed" }).click();
  await dialog.getByText("0/2 of this version owned").waitFor();
  await dialog.getByText(/^Versions \(\d+\)/).waitFor();
  await dialog.locator("li button[aria-pressed=false]").first().click();
  await dialog.getByText("You own 0 of this version").waitFor();
  equal(await dialog.getByRole("textbox", { name: "Copies needed" }).count(), 0, "saved controls on other version");
  await dialog.getByRole("button", { name: "Back to my card" }).click();
  await dialog.getByText("0/2 of this version owned").waitFor();
  const href = await dialog.getByRole("link", { name: "View on TCGplayer", exact: true }).getAttribute("href");
  if (!href.includes("tcgplayer.com")) throw new Error(`link: ${href}`);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  equal(await page.evaluate(() => document.activeElement?.textContent), "Versions card", "focus returns to");
});

await check("Undo inside the popout is clickable", async () => {
  await page.getByRole("button", { name: "Versions card", exact: true }).click();
  await dialog.getByRole("button", { name: "Add", exact: true }).click();
  await dialog.getByText("1/2 of this version owned").waitFor();
  // The toast follows once the write is confirmed.
  await page.waitForTimeout(600);
  await dialog.getByRole("button", { name: "Undo" }).last().click();
  await dialog.getByText("0/2 of this version owned").waitFor();
  await closeDialog();
});

await check("A card with no catalog match still opens and links to a search", async () => {
  await page.getByRole("button", { name: "Bare card", exact: true }).click();
  await dialog.getByRole("link", { name: "Search TCGplayer" }).waitFor();
  await closeDialog();
});

await check("Edit saves name and notes", async () => {
  await page.getByRole("button", { name: "Bare card", exact: true }).click();
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Name").fill("Renamed card");
  await dialog.getByLabel("Notes").fill("From a friend");
  await dialog.getByLabel("Name").press("Enter");
  await tile("Renamed card").getByText("From a friend").waitFor();
});

await check("Delete asks first", async () => {
  await page.getByRole("button", { name: "Delete Delete me" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "detached" });
  equal(await tile("Delete me").count(), 1, "tile after cancel");
  await page.getByRole("button", { name: "Delete Delete me" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await until(() => tile("Delete me").count(), 0, "tiles after delete");
});

await check("Pasting an image opens the add form and saves a compressed card", async () => {
  await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 900, height: 1260 });
    canvas.getContext("2d").fillRect(0, 0, 900, 1260);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    const data = new DataTransfer();
    data.items.add(new File([blob], "card.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true }));
  });
  await dialog.getByRole("heading", { name: "Add card" }).waitFor();
  await dialog.getByLabel("Name").fill("Pasted card");
  await dialog.getByRole("button", { name: "Add card" }).click();
  await tile("Pasted card").waitFor();
  await dialog.waitFor({ state: "detached" });
  const src = await tile("Pasted card").locator("img").getAttribute("src");
  if (!/^data:image\/(webp|jpeg)/.test(src) || src.length > 140000) throw new Error(`image: ${src.slice(0, 30)} ${src.length}`);
});

await check("Search, dropdown by keyboard, and clear", async () => {
  await page.getByRole("searchbox").fill("versions");
  await until(() => tiles.count(), 1, "search results");
  await page.getByRole("searchbox").fill("");
  const color = page.getByRole("button", { name: /^Color:/ });
  await color.focus();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("listbox", { name: "Color" }).waitFor();
  await page.keyboard.type(manyVersions.color);
  await page.keyboard.press("Enter");
  equal(await color.getAttribute("aria-label"), `Color: ${manyVersions.color}`);
  equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), `Color: ${manyVersions.color}`, "focus");
  await page.getByRole("button", { name: "Clear filters" }).click();
  equal(await color.getAttribute("aria-label"), "Color: All colors");
});

await check("Sort by price, high to low", async () => {
  await page.getByRole("button", { name: /^Sort:/ }).click();
  await page.getByRole("option", { name: "Price (high to low)" }).click();
  await until(() => tiles.first().locator(".tile-open").innerText(), "Versions card", "first card");
});

// ---------- Missing Playables ----------
await go("Missing Playables");
await check("Typed needed on Missing Playables never changes what's owned; 0 removes, with Undo", async () => {
  const completed = await navCount("Completed");
  const missing = await navCount("Missing Playables");
  const box = tile("Need three").getByRole("textbox", { name: "Copies needed" });
  await box.fill("1");
  await box.press("Enter");
  await until(() => box.inputValue(), "1", "needed");
  equal(await navCount("Completed"), completed, "Completed count");
  await tile("Need three").hover();
  await tile("Need three").getByRole("button", { name: "Decrease copies needed" }).click();
  await until(() => navCount("Missing Playables"), missing - 1, "Missing count at 0");
  equal(await navCount("Completed"), completed, "Completed count at 0");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await until(() => navCount("Missing Playables"), missing, "Missing count after undo");
});

await check("Search adds a single card to Missing Playables", async () => {
  const before = await navCount("Missing Playables");
  await page.getByRole("button", { name: "Search cards" }).click();
  await dialog.getByRole("searchbox").fill("op13-120");
  await dialog.getByRole("button", { name: /^Add 4 of Sabo/ }).click();
  await dialog.getByText("In Missing").waitFor();
  equal(await navCount("Missing Playables"), before + 1, "Missing count");
  await page.waitForTimeout(600);
  await dialog.getByRole("button", { name: "Undo" }).last().click();
  await until(() => navCount("Missing Playables"), before, "Missing count after undo");
  await closeDialog();
});

await check("Wanting fewer copies doesn't count as owning them", async () => {
  await page.getByRole("button", { name: "Need four", exact: true }).click();
  await dialog.getByText("You own 0 of this version").waitFor();
  await dialog.getByText("0/4 playset owned").waitFor();
  await dialog.getByRole("button", { name: "Decrease copies needed" }).click();
  await dialog.getByText("0/3 playset owned").waitFor();
  await dialog.getByRole("button", { name: "Increase copies needed" }).click();
  await dialog.getByText("0/4 playset owned").waitFor();
  await closeDialog();
});

await check("Got the last copy moves it to Completed, with Undo", async () => {
  await tile("Need one").getByRole("button", { name: /^Add 1/ }).click();
  await toast("Need one moved to Completed.").waitFor();
  equal(await tile("Need one").count(), 0, "tile");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await tile("Need one").waitFor();
});

await check("Remove sets: nothing preselected, confirm step, Undo restores", async () => {
  const before = await navCount("Missing Playables");
  await page.getByRole("button", { name: "Remove sets" }).click();
  equal(await dialog.locator("input:checked").count(), 0, "preselected sets");
  equal(await dialog.getByRole("button", { name: "Choose a set" }).isDisabled(), true, "continue disabled");
  await dialog.getByRole("button", { name: "Select all" }).click();
  await dialog.getByRole("button", { name: /^Continue with/ }).click();
  equal(await navCount("Missing Playables"), before, "count before confirming");
  await dialog.getByRole("button", { name: /^Remove \d+ card/ }).click();
  await toast(/^Removed \d+ cards? from Missing Playables/).waitFor();
  await until(() => navCount("Missing Playables"), 0, "count after removing");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await until(() => navCount("Missing Playables"), before, "count after undo");
});

await check("Remove sets: opening a set lets you remove just one rarity", async () => {
  const before = await navCount("Missing Playables");
  await page.getByRole("button", { name: "Remove sets" }).click();
  await dialog.locator("button[aria-expanded=false]").first().click();
  const rarity = dialog.getByRole("checkbox", { name: /^Remove (SR|SEC|R|UC|C) from/ }).first();
  await rarity.check();
  await dialog.getByRole("button", { name: /^Continue with/ }).click();
  const remove = dialog.getByRole("button", { name: /^Remove \d+ card/ });
  const count = Number((await remove.innerText()).match(/\d+/)[0]);
  await remove.click();
  await until(() => navCount("Missing Playables"), before - count, "count after removing");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await until(() => navCount("Missing Playables"), before, "count after undo");
});

await check("Import R: all sets, or only the special ones, which the (i) lists", async () => {
  await page.getByRole("button", { name: "Import R", exact: true }).click();
  await dialog.getByRole("heading", { name: "Import R cards" }).waitFor();
  const all = await dialog.getByRole("checkbox").count();
  if (all <= 5) throw new Error(`only ${all} sets offered`);
  await dialog.getByRole("switch", { name: "Only special sets" }).click();
  await until(() => dialog.getByRole("checkbox").count(), 5, "special sets");
  equal(await dialog.getByRole("switch", { name: /Block/ }).count(), 0, "block switches");
  await dialog.getByRole("button", { name: /^Special sets:/ }).hover();
  await page.locator(".floating", { hasText: "PRB02, EB01, EB02, EB03, EB05" }).waitFor();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "detached" });
});

await check("Import SR: block switch, set picker, preview, add", async () => {
  const before = await navCount("Missing Playables");
  await page.getByRole("button", { name: "Import SR" }).click();
  const sets = dialog.getByRole("checkbox");
  const shown = await sets.count();
  const block2 = dialog.getByRole("switch", { name: /Block 2/ });
  equal(await block2.getAttribute("aria-checked"), "false");
  await block2.click();
  equal(await block2.getAttribute("aria-checked"), "true");
  if ((await sets.count()) >= shown) throw new Error("Block 2 sets weren't hidden");
  await block2.click();
  await dialog.getByRole("button", { name: "Select none" }).click();
  equal(await dialog.getByRole("button", { name: "Preview cards" }).isDisabled(), true, "preview disabled");
  await sets.first().check();
  await dialog.getByRole("button", { name: "Preview cards" }).click();
  await dialog.getByRole("heading", { name: "Check the cards" }).waitFor();
  const add = dialog.getByRole("button", { name: /^Add \d+ card/ });
  const count = Number((await add.innerText()).match(/\d+/)[0]);
  await dialog.getByRole("checkbox").first().uncheck();
  equal(Number((await add.innerText()).match(/\d+/)[0]), count - 1, "cards to add");
  await add.click();
  await toast(`Added ${count - 1} of ${count - 1} card`).waitFor();
  await until(() => navCount("Missing Playables"), before + count - 1, "Missing count");
});

await check("Got on a Wishlist alt: every copy reaches Completed and lowers Missing by the same amount", async () => {
  const base = catalog.find((c) => c.productId === 657410);
  const alt = catalog.find((c) => c.productId === 657413);
  await seedCards(uid, [
    savedFrom(base, { name: "Sabo base", section: "playables", copiesWanted: 4 }),
    savedFrom(alt, { name: "Sabo alt", copiesWanted: 3 }),
  ]);
  const need = () => tile("Sabo base").getByRole("textbox", { name: "Copies needed" }).inputValue();
  await go("Wishlist");
  const t = tile("Sabo alt");
  const amount = t.getByRole("textbox", { name: "Copies to add" });
  await amount.fill("2");
  await amount.press("Enter");
  await t.getByRole("button", { name: /^Add 2:/ }).click();
  await until(() => t.getByRole("textbox", { name: "Copies needed" }).inputValue(), "1", "left on Wishlist");
  await go("Missing Playables");
  await until(need, "2", "needed after 2");
  await go("Wishlist");
  await t.getByRole("button", { name: /^Add 1:/ }).click();
  await until(() => t.count(), 0, "Wishlist tile");
  await go("Missing Playables");
  await until(need, "1", "needed after 3");
  await go("Completed");
  await page.getByRole("searchbox").fill("OP13-120");
  await until(() => tiles.count(), 1, "Completed entries");
  equal(await tiles.first().getByRole("textbox", { name: "Copies of this version" }).inputValue(), "3", "copies owned");
  await page.getByRole("searchbox").fill("");
});

await check("Copies recorded on an older Wishlist card can be moved to Completed", async () => {
  const card = catalog.find((c) => c.productId === 657414);
  await seedCards(uid, [savedFrom(card, { name: "Old got", copiesWanted: 4, copiesAcquired: 3 })]);
  const before = await navCount("Completed");
  await go("Wishlist");
  await page.getByRole("button", { name: "Move to Completed" }).click();
  await toast("Moved 3 copies to Completed.").waitFor();
  await until(() => navCount("Completed"), before + 1, "Completed count");
  await until(() => tile("Old got").getByRole("textbox", { name: "Copies needed" }).inputValue(), "1", "left on Wishlist");
});

// ---------- Completed ----------
await go("Completed");
await check("Another version can be added to Completed as its own entry", async () => {
  const before = await navCount("Completed");
  const card = uniqueBases.slice(10, 14).find((b) => catalog.some((c) => c.cardNumber === b.cardNumber && c !== b));
  if (!card) return;
  await page.locator(`article:has-text("${card.cardNumber}") .tile-open`).first().click();
  await dialog.locator("li button[aria-pressed=false]").first().click();
  await dialog.getByRole("button", { name: "Increase copies to add" }).click();
  await dialog.getByRole("button", { name: "Add 2 to Completed" }).click();
  await dialog.getByText("You own 2 of this version").waitFor();
  await until(() => navCount("Completed"), before + 1, "Completed count");
  await dialog.getByRole("button", { name: "Add 1 to Completed" }).click();
  await dialog.getByText("You own 3 of this version").waitFor();
  equal(await navCount("Completed"), before + 1, "no duplicate entry");
  await closeDialog();
});

await check("Lowering an owned count adds the card back to Missing Playables", async () => {
  const before = await navCount("Missing Playables");
  const t = tile("Own four");
  await t.hover();
  await t.getByRole("button", { name: "Decrease copies of this version" }).click();
  await until(() => navCount("Missing Playables"), before + 1, "Missing count");
  await t.getByRole("button", { name: "Increase copies of this version" }).click();
  await until(() => navCount("Missing Playables"), before, "Missing count after restock");
});

await check("Remove all clears the copies, puts the playset back in Missing, and can be undone", async () => {
  const before = await navCount("Missing Playables");
  await tile("Own four").getByRole("button", { name: /^Remove all copies/ }).click();
  await until(() => tile("Own four").count(), 0, "tile");
  await until(() => navCount("Missing Playables"), before + 1, "Missing count");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await tile("Own four").waitFor();
  await until(() => navCount("Missing Playables"), before, "Missing count after undo");
});

// ---------- Catalog ----------
await go("Catalog");
await check("Catalog fills in without scrolling", async () => {
  let last = -1;
  for (let i = 0; i < 40 && (await tiles.count()) !== last; i++) {
    last = await tiles.count();
    await page.waitForTimeout(500);
  }
  if (last <= 180) throw new Error(`stopped at ${last} cards`);
});

await check("Block switches hide those sets when on, and survive a reload", async () => {
  const count = async () => Number((await page.locator("dl dd:visible").first().innerText()).replace(",", ""));
  const before = await count();
  const block1 = page.getByRole("switch", { name: /Block 1/ });
  equal((await block1.innerText()).includes("Shown"), true);
  await block1.click();
  equal((await block1.innerText()).includes("Hidden"), true);
  if ((await count()) >= before) throw new Error("no cards filtered out");
  await page.reload();
  equal(await page.getByRole("switch", { name: /Block 1/ }).getAttribute("aria-checked"), "true");
  await page.getByRole("switch", { name: /Block 1/ }).click();
});

await check("Heart adds one copy, then removes it; the popout can remove it too", async () => {
  const before = await navCount("Wishlist");
  const t = tiles.nth(7);
  await t.getByRole("button", { name: /^Add to Wishlist/ }).click();
  await t.getByRole("button", { name: /^Remove from Wishlist/ }).waitFor();
  equal(await dialog.count(), 0, "open dialogs");
  await until(() => navCount("Wishlist"), before + 1, "Wishlist count");
  await t.getByRole("button", { name: /^Remove from Wishlist/ }).click();
  await t.getByRole("button", { name: /^Add to Wishlist/ }).waitFor();
  await until(() => navCount("Wishlist"), before, "Wishlist count after removing");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await until(() => navCount("Wishlist"), before + 1, "Wishlist count after undo");
  await t.locator(".tile-open").click();
  equal(await dialog.getByRole("button", { name: "Add to Wishlist" }).count(), 0, "add button");
  await dialog.getByRole("button", { name: "Remove from Wishlist" }).click();
  await dialog.getByRole("button", { name: "Add to Wishlist" }).waitFor();
  await closeDialog();
  await until(() => navCount("Wishlist"), before, "Wishlist count after the popout");
});

await check("Popout adds a chosen version and number of copies", async () => {
  const before = await navCount("Wishlist");
  await tiles.nth(1).locator(".tile-open").click();
  await dialog.getByRole("textbox", { name: "Copies to add" }).fill("3");
  await dialog.getByRole("textbox", { name: "Copies to add" }).press("Enter");
  await dialog.getByRole("button", { name: "Add to Wishlist" }).click();
  await dialog.waitFor({ state: "detached" });
  await until(() => navCount("Wishlist"), before + 1, "Wishlist count");
});

await check("Each page keeps its own search", async () => {
  await page.getByRole("searchbox").fill("Luffy");
  await go("Completed");
  equal(await page.getByRole("searchbox").inputValue(), "", "Completed search");
  await page.getByRole("searchbox").fill("Shanks");
  for (const name of ["Wishlist", "Missing Playables"]) {
    await go(name);
    equal(await page.getByRole("searchbox").inputValue(), "", `${name} search`);
  }
  await go("Catalog");
  equal(await page.getByRole("searchbox").inputValue(), "Luffy", "search");
});

// ---------- Phone ----------
await page.setViewportSize({ width: 390, height: 844 });
for (const path of ["/", "/missing", "/completed", "/catalog"]) {
  await check(`Phone ${path}: 3 columns, no sideways scroll, 44px targets`, async () => {
    await page.goto(BASE_URL + path);
    await tiles.first().waitFor();
    const result = await page.evaluate(() => {
      const cards = [...document.querySelectorAll("article.tile")].map((e) => e.getBoundingClientRect());
      const small = [...document.querySelectorAll("button, a, input:not([type=file]), [role=switch]")]
        .filter((e) => !e.classList.contains("tile-open") && e.checkVisibility() && e.getBoundingClientRect().width > 1)
        .filter((e) => !e.matches('a[href="#main"]'))
        .map((e) => [e.getAttribute("aria-label") ?? e.textContent, e.getBoundingClientRect()])
        .filter(([, r]) => r.height < 43.5 || r.width < 43.5)
        .map(([label, r]) => `${label} ${Math.round(r.width)}x${Math.round(r.height)}`);
      return {
        columns: cards.filter((r) => r.top === cards[0].top).length,
        sideways: document.documentElement.scrollWidth > window.innerWidth,
        small: [...new Set(small)].slice(0, 4).join("; "),
      };
    });
    equal(result.columns, 3, "columns");
    equal(result.sideways, false, "sideways scroll");
    equal(result.small, "", "targets under 44px");
  });
}

await check("Phone: toast shows above the tab bar", async () => {
  await page.goto(BASE_URL);
  await tile("Wish two").getByRole("button", { name: /^Add 1:/ }).click();
  await toast(/Wish two|Added 1 copy/).waitFor();
  await page.waitForTimeout(400); // slide-in
  const box = await toast(/Wish two|Added 1 copy/).boundingBox();
  const nav = await page.getByRole("navigation", { name: "Pages" }).last().boundingBox();
  if (box.y + box.height > nav.y) throw new Error("covered by the tab bar");
});

equal(errors.length, 0, `page errors (${errors.join(" | ")})`);
console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} failed.`);
await browser.close();
process.exit(failed === 0 ? 0 : 1);
