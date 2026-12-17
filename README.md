# Ynotlist

A wishlist tracker for the One Piece Card Game. Keep track of the cards you
want, how many copies you still need, and what it would cost to finish.

> Fan project, not affiliated with Bandai or TCGplayer.

## Features

- **Wishlist, Missing Playables and Completed** lists, with a copy counter on
  each card. The playset goal is 4 copies, or 1 for leaders.
- **Catalog** of leaders, commons, uncommons, rares, super rares and secret
  rares, including alternate arts, with filters, sorting and TCGplayer prices
  and links.
- **Import** every card you're missing by rarity, with older sets hidden if you
  like.
- **Add your own cards** by pasting, dropping or uploading a picture.
- **Stats**: playsets completed, collection value, cost to finish and progress
  by set.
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

This rebuilds `data/cards.json` and `data/cards.csv`. Commit `data/cards.json`,
because the app can't build without it. Raw downloads are cached in `data/` and
ignored by Git. TCGCSV files refresh at most once a day. To get new card details
from optcgapi, delete `data/raw-*.json` first.

## Deploying

The app runs on [Vercel](https://vercel.com) or any host that supports Next.js.

1. Import the repository in Vercel.
2. Add the six `NEXT_PUBLIC_FIREBASE_*` variables to the project's settings.
   Leave `NEXT_PUBLIC_USE_EMULATOR` out.
3. Deploy.
4. In the Firebase console, add your site's domain under **Authentication >
   Settings > Authorized domains**. Google sign-in needs this.
5. Deploy `firestore.rules` whenever it changes. Vercel doesn't do this.

## Data credits

- [TCGCSV](https://tcgcsv.com): cards, versions, images, and TCGplayer prices
  and links
- [optcgapi](https://optcgapi.com): card text, color, cost, power and other
  details

Fan project, not affiliated with Bandai or TCGplayer. One Piece Card Game names
and card images belong to their owners.
