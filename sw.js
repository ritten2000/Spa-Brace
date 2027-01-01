/**
 * Offline copy of the game. With a connection the page itself always comes from the network, so an update shows at once.
 * The build fills in the version and the file list, see vite.config.ts.
 */
const VERSION = "aa7c7aef2702";
const FILES = ["assets/UnrealBloomPass-BMzru7yp.js","assets/UnrealBloomPass-DCcl4fUE.css","assets/engineWorklet-D0n2dMuR.js","assets/index-BFdXdXBr.js","audio/engine.mp3","audio/garage.mp3","audio/radio.mp3","audio/shifts.wav","boards/art.webp","boards/decals.webp","brand/boss-full.webp","brand/boss.webp","brand/crew-full.webp","brand/engineer-full.webp","brand/engineer.webp","brand/icon-192.png","brand/icon-maskable.png","brand/icon.png","brand/logo.webp","brand/strip.webp","index.html","manifest.webmanifest","models/beer.glb","models/beertje.glb","models/botsauto.glb","models/botssport.glb","models/f1_car_base.glb","version.json"];
/** What only the kart needs: fetched on the first visit to it, so the other game does not wait for it. */
const KART = ["assets/kart-B0qcvY_W.js","assets/kart-D41Znb92.css","assets/lil-gui.module.min-CLsvbzn0.js","audio/belfort.mp3","audio/kart.mp3","kart.html","models/bruggebelfort.glb","models/bruggehuizen.glb","models/bruggepoort.glb","models/frietkot.glb","models/havenboog.glb","models/havenkraan.glb","models/havenpoort.glb","models/kid.glb","models/manneke.glb","models/miner.glb","models/waffles.glb","textures/kasseien-height.webp","textures/kasseien.webp","textures/manneke.webp"];
const PREFIX = 'spabrace:';
const CACHE = PREFIX + VERSION;
/** Longest wait for a slow network, ms, before the copy is used. */
const PATIENCE = 4000;
/** The copy was fetched without the headers that a script or model request sends, so those must not decide. */
const ANY = { ignoreSearch: true, ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function networkFirst(request, fallback) {
  const cache = await caches.open(CACHE);
  // Ask the server itself: the browser may otherwise hand out its own copy for minutes after an update.
  const network = request.mode === 'navigate' ? fetch(request.url, { cache: 'no-cache' }) : fetch(request);
  const copy = async () => (await cache.match(fallback, ANY)) ?? network;
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE));
  try {
    const response = await Promise.race([network, late]);
    return response?.ok ? response : await copy();
  } catch {
    return copy();
  }
}

/** Fetches the files of the kart that are not here yet. */
async function keepKart() {
  const cache = await caches.open(CACHE);
  for (const file of KART) if (!(await cache.match(file, ANY))) await cache.add(new Request(file, { cache: 'no-cache' })).catch(() => undefined);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    const kart = url.pathname.endsWith('/kart.html');
    event.respondWith(networkFirst(request, kart ? 'kart.html' : 'index.html'));
    if (kart) event.waitUntil(keepKart());
  }
  // Names in assets/ hold a hash of the content, so a copy is never out of date.
  else if (url.pathname.includes('/assets/')) event.respondWith(caches.match(request, ANY).then((hit) => hit ?? fetch(request)));
  else event.respondWith(networkFirst(request, request));
});
