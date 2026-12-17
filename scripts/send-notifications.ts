/**
 * Checks every user's watched prices and emails their new notifications, one
 * email per person. Run by .github/workflows/notify.yml after each price
 * update.
 *
 * Usage: tsx scripts/send-notifications.ts <latest.json> [--dry-run]
 *
 * It can read every account, and the repository's logs are public, so it only
 * ever prints counts: never an email address, user ID, card or error message
 * that could contain one.
 */
import { existsSync, readFileSync } from "node:fs";
import { cert, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getAuth, type UserRecord } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import nodemailer from "nodemailer";
import { ANNOUNCEMENTS } from "../lib/announcement-list";
import type { Message, Watch } from "../lib/market-watch";
import { priceAt, todayUtc, type SetPrices } from "../lib/price-history";

const DAY_MS = 24 * 60 * 60 * 1000;
// Older ones aren't news anymore, e.g. after the job was off for a while.
const MAX_AGE_MS = 3 * DAY_MS;
const MAX_LISTED = 30;

const { FIREBASE_SERVICE_ACCOUNT, SMTP_USER, SMTP_PASSWORD } = process.env;
const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SITE_URL = (process.env.SITE_URL || "").replace(/\/$/, "");

const pricesPath = process.argv[2];
const dryRun = process.argv.includes("--dry-run");

const totals = { users: 0, drops: 0, emails: 0, failed: 0 };
const money = (amount: number) => `$${amount.toFixed(2)}`;
const oneLine = (text: unknown) => String(text).replace(/\s+/g, " ").slice(0, 120);

function readServiceAccount(json: string): ServiceAccount {
  try {
    return JSON.parse(json);
  } catch {
    // The parser's own message quotes the key.
    throw new Error("FIREBASE_SERVICE_ACCOUNT isn't valid JSON. Paste the whole key file.");
  }
}

/** The same check the app makes when it's opened (checkWatch in lib/market-watch.ts). */
async function checkWatches(user: DocumentReference, prices: SetPrices) {
  const { docs } = await user.collection("watches").get();
  for (const { ref, data } of docs.map((d) => ({ ref: d.ref, data: d.data() as Watch }))) {
    const price = priceAt(prices, Number(ref.id), todayUtc());
    if (price === null || price < data.below === data.alerted) continue;
    if (dryRun) {
      if (price < data.below) totals.drops++;
      continue;
    }
    const dropped = await ref.firestore.runTransaction(async (tx) => {
      const watch = (await tx.get(ref)).data() as Watch | undefined;
      if (!watch || price < watch.below === watch.alerted) return false;
      const isBelow = price < watch.below;
      tx.update(ref, { alerted: isBelow });
      if (!isBelow) return false;
      const { productId, name, cardNumber, imageUrl, below } = watch;
      tx.set(user.collection("messages").doc(), {
        productId,
        name,
        cardNumber,
        imageUrl,
        below,
        price,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
      return true;
    });
    if (dropped) totals.drops++;
  }
}

/** Emails what the user hasn't seen or been sent yet, then records it. */
async function emailNew(account: UserRecord, user: DocumentReference, send: (to: string, subject: string, text: string) => Promise<void>) {
  const settings = user.collection("settings");
  const [profile, seen, sent] = await Promise.all(
    ["profile", "announcements", "emails"].map(async (id) => (await settings.doc(id).get()).data() ?? {})
  );
  // Unconfirmed addresses could belong to someone else.
  if (!account.email || !account.emailVerified || account.disabled || profile.emailNotifications === false) return;

  const now = Date.now();
  const recent = await user
    .collection("messages")
    .where("createdAt", ">", Timestamp.fromMillis(now - MAX_AGE_MS))
    .orderBy("createdAt", "desc")
    .get();
  const messages = recent.docs.filter((d) => !d.data().read && !d.data().emailed);
  const joined = Date.parse(account.metadata.creationTime);
  const news = ANNOUNCEMENTS.filter((a) => {
    const at = Date.parse(a.sentAt);
    return at <= now && at > now - MAX_AGE_MS && at > joined && !seen[a.id] && !sent[a.id];
  });
  const count = messages.length + news.length;
  if (count === 0) return;

  const drops = messages.map((d) => {
    const { name, cardNumber, below, price } = d.data() as Message;
    return { title: `${oneLine(name)} dropped below ${money(below)}`, detail: `${oneLine(cardNumber)}, now ${money(price)}` };
  });
  const lines = [
    ...news.map((a) => a.text),
    ...drops.slice(0, MAX_LISTED).map((d) => `${d.title} (${d.detail})`),
    ...(drops.length > MAX_LISTED ? [`And ${drops.length - MAX_LISTED} more.`] : []),
  ];
  const subject = count > 1 ? `${count} new notifications` : oneLine(news[0]?.text ?? drops[0].title);
  const footer = [
    SITE_URL && `See your notifications: ${SITE_URL}/notifications`,
    `To stop these emails, turn off Email notifications in Settings${SITE_URL && `: ${SITE_URL}/settings`}`,
  ].filter(Boolean);

  if (!dryRun) {
    await send(account.email, `Ynotlist: ${subject}`, `${lines.join("\n\n")}\n\n--\n${footer.join("\n")}\n`);
    // One may have been deleted since. The others still have to be recorded, so nobody gets them twice.
    await Promise.allSettled([
      ...messages.map((d) => d.ref.update({ emailed: true })),
      ...(news.length > 0
        ? [settings.doc("emails").set(Object.fromEntries(news.map((a) => [a.id, true])), { merge: true })]
        : []),
    ]);
  }
  totals.emails++;
}

async function main() {
  if (!FIREBASE_SERVICE_ACCOUNT || !SMTP_USER || !SMTP_PASSWORD) {
    console.log("Email isn't set up, so nothing was sent. See \"Email notifications\" in README.md.");
    return;
  }
  const app = initializeApp({ credential: cert(readServiceAccount(FIREBASE_SERVICE_ACCOUNT)) });
  const auth = getAuth(app);
  const db = getFirestore(app);
  const mailer = nodemailer.createTransport({
    host: SMTP_HOST,
    port: 465,
    secure: true,
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
  });
  const send = async (to: string, subject: string, text: string) => {
    await mailer.sendMail({ from: { name: "Ynotlist", address: SMTP_USER }, to, subject, text });
  };

  const prices: SetPrices | null =
    pricesPath && existsSync(pricesPath) ? JSON.parse(readFileSync(pricesPath, "utf8")) : null;
  if (!prices) console.log("No price file yet, so watched prices weren't checked.");

  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(1000, pageToken);
    for (const account of page.users) {
      const user = db.doc(`users/${account.uid}`);
      totals.users++;
      try {
        if (prices) await checkWatches(user, prices);
        await emailNew(account, user, send);
      } catch (err) {
        totals.failed++;
        console.log(`One account failed: ${codeOf(err)}`);
      }
    }
    pageToken = page.pageToken;
  } while (pageToken);

  console.log(
    `${dryRun ? "Dry run, nothing sent or saved. " : ""}Accounts: ${totals.users}. Price drops: ${totals.drops}. ` +
      `Emails: ${totals.emails}. Failed: ${totals.failed}.`
  );
  if (totals.failed > 0) process.exitCode = 1;
}

/** Only the error's code: its message can contain an email address. */
const codeOf = (err: unknown) => String((err as { code?: unknown } | null)?.code ?? "unknown error");

main().catch((err) => {
  const isOwn = err instanceof Error && err.message.startsWith("FIREBASE_SERVICE_ACCOUNT");
  console.log(`::error::${isOwn ? err.message : `Notifications failed: ${codeOf(err)}`}`);
  process.exit(1);
});
