# Ynotlist

A wishlist tracker for the One Piece Card Game. Keep track of the cards you
want, how many copies you still need, and what it would cost to finish.

> Fan project, not affiliated with Bandai or TCGplayer.

## Features

- **Buylist** (Wishlist and Playset) and **Collection** lists, with a copy counter on
  each card. The playset goal is 4 copies, or 1 for leaders and DON!!.
- **Discover**: a catalog of leaders, commons, uncommons, rares, super rares, secret
  rares, promos and DON!! cards, including alternate arts, with filters, sorting and TCGplayer prices
  and links.
- **Sealed**, a tab on Discover: booster boxes, packs, double packs, illustration boxes, starter decks, gift sets,
  promo packs and cases, with prices, price history and price alerts.
- **Import** every card you're missing by rarity, with older sets hidden if you
  like.
- **Search** any card, in any version, and add it to your Wishlist. Add a rarity or version to narrow it down:
  "luffy sr", "nami leader", "zoro sp", "ace alt".
- **Stats**: playsets completed, collection value, cost to finish and progress
  by set.
- **Sell**, a tab on the Collection page: move copies there from any card you own, or add them from Discover, and see what they're worth. They
  stop counting toward your Collection and playsets until you move them back.
- **Performance**, a tab on the Collection page: what your cards are worth over time, with price charts, what
  you paid, and separate portfolios such as "For Sale". Single, ungraded cards
  only.
- **Decks**: pick a leader, 50 cards in its colors and 10 DON!!, see what you own and
  what the rest costs, and send the cards you need to Playset. Deck lists can
  be imported and copied.
- **Market Watch**: set a price on any card and get a notification, and an email,
  when it drops below it. **Rising** and **Dropping** list cards whose price
  jumped or fell in the last 1 to 30 days. **Search** shows any card's change over the same periods.
- **Price history** for any card, from the button in its details.
- **Sharing link**: an optional public page at `/share?id=<username>`, showing
  only the lists you choose.
- **Accounts** with Google or email and password, unique usernames, and dark
  and light themes.

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router), React 19 and TypeScript
- Tailwind CSS 4
- Firebase Authentication and Cloud Firestore
- Playwright and the Firebase emulators for test scripts

## Setup

You need Node.js 22.13 or newer (22.x), or 24 or newer, and a Firebase project.
The emulators also need Java.

1. Install the packages:

   ```bash
   npm install
   ```

2. In the [Firebase console](https://console.firebase.google.com), create a
   project, then:
   - add a **Web app**
   - under **Authentication > Sign-in method**, turn on **Google** and
     **Email/Password**
   - create a **Firestore** database

3. Copy `.env.local.example` to `.env.local` and fill in the values from your
   web app's settings.

4. Deploy the security rules to your project:

   ```bash
   npx firebase login
   npx firebase deploy --only firestore:rules --project <your-project-id>
   ```

   `npm run deploy-rules` does the same for the original `ynotlist` project.

5. Start the app and open <http://localhost:3000>:

   ```bash
   npm run dev
   ```

## Environment variables

| Variable | Needed | What it is |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Sign-in domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes | From the same Firebase settings |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Yes | From the same Firebase settings |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | Firebase web app ID |
| `NEXT_PUBLIC_USE_EMULATOR` | No | `1` uses the local emulators. Ignored in production builds |

The Firebase values are sent to the browser, so they aren't secret. Access to
data is controlled by `firestore.rules`.

### Using the emulators

Set `NEXT_PUBLIC_USE_EMULATOR=1` in `.env.local`, then run `npm run emulators`
and `npm run dev` in two terminals. With the emulators running,
`node scripts/test-rules.mjs` checks the security rules.

## Updating card data

```bash
npm run fetch-cards
```

This rebuilds `data/cards.json`, `data/card-text.json` and `data/cards.csv`.
Commit `data/cards.json` and `data/card-text.json`, because the app can't build
without them. The rules text is kept in its own file so the app only downloads
it when a card is opened. Raw downloads are cached in `data/` and
ignored by Git. TCGCSV files refresh at most once a day. To get new card details
from optcgapi, delete `data/raw-*.json` first.

Cards the catalog leaves out go to `data/extra-cards.json`, so you can still add
them to a portfolio. Sealed products go to `data/sealed.json`. Commit both files too.

## Price history

The **Update prices** workflow (`.github/workflows/update-prices.yml`) saves each card's market
price every day to the `price-data` branch, one file per set, plus `SEALED.json` for every sealed product. The app reads them
from there, so the repository has to be public. The branch only ever holds
prices. Daily prices are kept for 90 days, then one per week. Days it missed are
filled in on the next run.

To fill in past prices, open **Actions > Update prices > Run workflow** on
GitHub and tick the backfill box. It downloads up to 900 MB from TCGCSV's
archive, with a pause between files, so it can take half an hour. Their rules
allow downloading each file once, so days that are saved are never downloaded
again.

Days whose archive is missing or bad are skipped and listed in
`prices/skipped-days.json` on the `price-data` branch. If TCGCSV refuses more
downloads, the run stops and keeps what it has. Wait at least an hour, then run
it again to continue. The run's page on GitHub shows a summary.

A fork needs its own address in `PRICES_URL` in `lib/use-prices.ts`.

## Leaks

The **Update leaks** workflow (`.github/workflows/update-leaks.yml`) runs every hour and saves
the revealed cards of the sets in `data/leak-sets.json` to the `leak-data` branch, which
Discover's Leaks tab reads. To check now, use **Run workflow** on the workflow's page. Pictures and
reveal dates come from optcg.gg's spoilers page, card text from TCGCSV (synced at most once a day,
which is their rule), then from Bandai and TCGplayer once they have them.

To add a set, add it to `data/leak-sets.json` with its name, release date and `reveals` page, or
`null` to not check it. It shows on the tab once its first card is found. The job log says when
TCGplayer lists a set that isn't there yet, or has another date.

A set leaves the tab, and isn't checked again, once it's out and 90% of its leaked cards are in the
catalog. That needs `npm run fetch-cards` after the release, committed to `main`. Leaked cards that
still aren't in the catalog 30 days after release are listed in the job log, then removed.

If a site fails or refuses a check, the run fails with the reason and the last list stays up.

A brand-new card can have a picture a day or two before its text is typed out anywhere. To add
the text sooner, put it in `data/leak-text.json` on `main` (GitHub's website works too). It shows
up a few minutes later, and TCGplayer's text replaces it once it's there.

If every source missed a card, add it there too, with its `name` and `revealedOn` date, like EB06-012.
It has no picture until one of the sources does.

## Email notifications

The **Send notifications** workflow (`.github/workflows/notify.yml`) runs after
each price update. It checks watched prices and emails new notifications, at
most one email per person each time. Only confirmed addresses get email, and
anyone can turn it off in Settings. Until it's set up, notifications only show
in the app.

Under **Settings > Secrets and variables > Actions** on GitHub, add these
secrets:

| Secret | What it is |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | The whole key file from Firebase **Project settings > Service accounts**. It can read all user data, so never commit or share it |
| `SMTP_USER` | The address emails come from. Recipients see it |
| `SMTP_PASSWORD` | That account's password. For Gmail, an app password |

And these variables:

| Variable | What it is |
| --- | --- |
| `SITE_URL` | Your site's address, for the links in emails |
| `SMTP_HOST` | Only if it isn't Gmail. Uses port 465 |

To test it, run the workflow by hand: its "dry run" box only counts what it
would send. The logs are public, so they never include names or addresses.

Announcements to every user go in `lib/announcement-list.ts`.

## Deploying

The app runs on [Vercel](https://vercel.com) or any host that supports Next.js.

1. Import the repository in Vercel.
2. Add the six `NEXT_PUBLIC_FIREBASE_*` variables to the project's settings.
   Leave `NEXT_PUBLIC_USE_EMULATOR` out.
3. Deploy.
4. In the Firebase console, add your site's domain under **Authentication >
   Settings > Authorized domains**. Google sign-in needs this.
5. Deploy `firestore.rules` whenever it changes. Vercel doesn't do this.
6. Under **Settings > Git > Ignored Build Step**, choose a custom command and
   enter `[ "$VERCEL_GIT_COMMIT_REF" = "price-data" ]`, so daily prices don't
   start a build.

## Data credits

- [TCGCSV](https://tcgcsv.com): cards, versions, images, and TCGplayer prices
  and links
- [optcgapi](https://optcgapi.com): card text, color, cost, power and other
  details

Fan project, not affiliated with Bandai or TCGplayer. One Piece Card Game names
and card images belong to their owners.
