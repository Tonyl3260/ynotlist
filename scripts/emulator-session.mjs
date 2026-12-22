/**
 * Shared by the browser test scripts: signs in as a brand-new emulator user
 * and seeds fake saved cards for it. Talks only to the local emulators, and
 * stops if the app under test isn't using them.
 */
import { existsSync, readFileSync } from "node:fs";
import { chromium } from "playwright";

export const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
// Firestore keeps each project's data apart, so use the project the app is set up with.
const envFile = new URL("../.env.local", import.meta.url);
const PROJECT =
  (existsSync(envFile) &&
    readFileSync(envFile, "utf8")
      .match(/^NEXT_PUBLIC_FIREBASE_PROJECT_ID=["']?([^"'\s]+)/m)?.[1]) ||
  "demo-pulllist";
// The Auth emulator files every user under the project it was started with.
const AUTH = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-pulllist/accounts:query";
const FIRESTORE = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/users`;
// The emulator's built-in admin token; it means nothing outside the emulator.
const HEADERS = { "Content-Type": "application/json", Authorization: "Bearer owner" };

export const catalog = JSON.parse(readFileSync(new URL("../data/cards.json", import.meta.url), "utf8"));

async function listUids() {
  const res = await fetch(AUTH, { method: "POST", headers: HEADERS, body: "{}" });
  return ((await res.json()).userInfo ?? []).map((u) => u.localId);
}

export async function startSession(contextOptions = {}) {
  const before = new Set(await listUids());
  const browser = await chromium.launch();
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text());
  });

  await page.goto(BASE_URL);
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("button", { name: "Sign in with Google" }).click(),
  ]);
  if (!/^http:\/\/127\.0\.0\.1:9099\//.test((await popup.waitForURL(/.+/), popup.url()))) {
    await browser.close();
    throw new Error("The app isn't using the Auth emulator. Start it with NEXT_PUBLIC_USE_EMULATOR=1.");
  }
  await popup.getByText("Add new account").first().click();
  await popup.getByText("Auto-generate user information").click();
  await popup.getByRole("button", { name: /Sign in with Google/ }).click();
  // Signed in once the account menu shows.
  await page.getByRole("button", { name: /account/i }).first().waitFor();
  let uid;
  for (let i = 0; i < 50 && !uid; i++) {
    uid = (await listUids()).find((id) => !before.has(id));
    if (!uid) await page.waitForTimeout(100);
  }
  if (!uid) throw new Error("Couldn't find the new emulator user.");
  return { browser, context, page, errors, uid };
}

function toValue(v) {
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  return { stringValue: v };
}

export async function seedCards(uid, cards) {
  for (let i = 0; i < cards.length; i += 50) {
    await Promise.all(
      cards.slice(i, i + 50).map(async (card, j) => {
        const now = new Date(Date.now() - (i + j) * 1000);
        const fields = Object.fromEntries(
          Object.entries({ createdAt: now, updatedAt: now, ...card })
            .filter(([, v]) => v !== undefined && v !== null)
            .map(([k, v]) => [k, toValue(v)])
        );
        const res = await fetch(`${FIRESTORE}/${uid}/cards`, {
          method: "POST",
          headers: HEADERS,
          body: JSON.stringify({ fields }),
        });
        if (!res.ok) throw new Error(`Seeding failed: ${await res.text()}`);
      })
    );
  }
}

/** A saved card for a catalog printing. */
export function savedFrom(printing, overrides) {
  return {
    status: "active",
    section: "aa_wishlist",
    name: printing.name,
    cardNumber: printing.cardNumber,
    imageUrl: printing.imageUrl,
    productId: printing.productId,
    printingKey: printing.printingKey,
    copiesWanted: 4,
    copiesAcquired: 0,
    ...overrides,
  };
}
