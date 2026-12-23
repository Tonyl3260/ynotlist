// Ynotlist's service worker: keeps the app and card art on the device so pages
// open fast. Prices (raw.githubusercontent.com), your data (Firestore) and
// sign-in (/__/auth) are never handled here, so they always come from the network.

// Raise to throw away the saved pages and code, e.g. if a bad build got saved.
const VERSION = 1;
const PAGES = `pages-v${VERSION}`;
const CODE = `code-v${VERSION}`;
const ART = `card-art-v${VERSION}`;

// Card art comes from TCGplayer without CORS, so the browser can't see its
// size and counts each one as several MB of storage. Kept to a few hundred.
const MAX_ART = 300;
// Code files are named by content, so a new build adds files rather than
// changing them. Old builds' files fall out once there are this many.
const MAX_CODE = 300;
// Past this, a page that's slow to arrive is shown from the device instead.
const PAGE_WAIT_MS = 3000;

const ART_HOST = "tcgplayer-cdn.tcgplayer.com";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.add("/"))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, CODE, ART];
      for (const name of await caches.keys()) {
        if (!keep.includes(name)) await caches.delete(name);
      }
      // Starts the page's request while this worker wakes up.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    // Firebase's sign-in pages, served from this site. Never saved.
    if (url.pathname.startsWith("/__/")) return;
    if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
      event.respondWith(fromDeviceFirst(event, CODE, MAX_CODE));
    } else if (request.mode === "navigate") {
      event.respondWith(page(event));
    }
    // Everything else (page data for in-app navigation, the manifest, images
    // made on the server) goes straight to the network.
    return;
  }

  if (url.hostname === ART_HOST && request.destination === "image") {
    event.respondWith(fromDeviceFirst(event, ART, MAX_ART));
  }
});

/** Saved copy if there is one; otherwise the network, saving what comes back. */
async function fromDeviceFirst(event, cacheName, max) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(event.request);
  if (saved) return saved;
  const response = await fetch(event.request);
  // An opaque response (cross-origin, no CORS) hides its status, so it's saved as is.
  if (response.ok || response.type === "opaque") {
    event.waitUntil(save(cache, event.request, response.clone(), max));
  }
  return response;
}

/**
 * Pages: the network, so a new version of the app shows up right away. If it's
 * slow, the copy saved last time. Offline, a page never opened before shows
 * the home page's copy rather than the browser's error.
 */
async function page(event) {
  const cache = await caches.open(PAGES);
  const key = pageKey(event.request.url);
  const network = (async () => {
    const response = (await event.preloadResponse) || (await fetch(event.request));
    // A redirected response can't stand in for a later visit.
    if (response.ok && !response.redirected) {
      event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    }
    return response;
  })();
  // So a failure after the timeout isn't reported as unhandled.
  network.catch(() => {});

  // Offline: this page's copy, or else the home page's.
  const offline = async () => (await cache.match(key)) || (await cache.match("/")) || Response.error();

  const slow = new Promise((resolve) => setTimeout(resolve, PAGE_WAIT_MS));
  const first = await Promise.race([network.then(() => "network", () => "failed"), slow.then(() => "slow")]);
  if (first === "network") return network;
  if (first === "failed") return offline();
  // Slow: this page's copy if there is one, else keep waiting for it.
  return (await cache.match(key)) || network.catch(offline);
}

/** One saved copy per page, whatever its query string. */
function pageKey(href) {
  const url = new URL(href);
  return url.origin + url.pathname;
}

async function save(cache, request, response, max) {
  try {
    await cache.put(request, response);
  } catch {
    // Storage is full: start the art over rather than fail to show it.
    await caches.delete(ART);
    return;
  }
  const keys = await cache.keys();
  // Oldest first, as they were added.
  for (const old of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(old);
}
