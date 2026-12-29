// Kitnuvo service worker: makes the app work offline after the first visit.
const VERSION = "tv-v15";
const SHELL = ["/", "/tools", "/tool", "/assistant", "/workspace", "/workflows", "/history", "/settings", "/about", "/guide", "/open", "/intro.js", "/manifest.webmanifest", "/icon.svg", "/icon-192.png"];
// Nice to have offline. A missing one doesn't stop the rest.
const EXTRA = ["/khaleel-320.webp", "/khaleel-640.webp", "/khaleel-960.webp"];

// A tool or section that was never opened has no saved page of its own. These two can show any of them.
const anyPage = (path) => (/^\/(hi|ta)$/.test(path) ? "/" : /^\/(hi|ta)\/tools$/.test(path) ? "/tools" : /^\/(hi|ta)\/about$/.test(path) ? "/about" : /^\/((hi|ta)\/)?guide(\/|$)/.test(path) ? "/guide" : /^\/((hi|ta)\/)?[a-z0-9-]+$/.test(path) ? (path.endsWith("-tools") ? "/tools" : "/tool") : "/");

const SHARED = "tv-share"; // what another app has just shared, until a tool takes it

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL).then(() => Promise.allSettled(EXTRA.map((u) => c.add(u))))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("tv-") && k !== VERSION && k !== SHARED).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // The phone's share sheet sends files here. They are kept on the device and never go to a server.
  if (req.method === "POST" && url.origin === self.location.origin && url.pathname === "/open") return e.respondWith(sharedIn(req));
  if (req.method !== "GET") return;
  if (url.origin !== self.location.origin) return; // AI models are cached by the AI engine itself
  // Static build files and bundled engines never change for a given URL: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/vendor/") || /\.(png|svg|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()));
            return res.clone();
          }),
      ),
    );
    return;
  }
  // Workspace panes: the same page with a different ?id, so one copy serves them all offline.
  if (url.pathname === "/tool" && req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put("/tool", copy));
          }
          return res;
        })
        .catch(() => caches.match("/tool")),
    );
    return;
  }
  // A click inside Kitnuvo asks for a page's data, not the page. Offline, that data is either saved or it isn't: another page's copy
  // would send the browser to that page's address (every section opened "All tools"). An error makes it open the real address instead.
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Response.error())),
    );
    return;
  }
  // Pages: network first, fall back to cache (offline).
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match(url.pathname).then((h) => h || caches.match(anyPage(url.pathname))))),
  );
});

// The page asks for this once it is quiet: save every script and style of this build, a few at a time.
let keeping = null;
self.addEventListener("message", (e) => {
  if (e.data === "keep-all") e.waitUntil((keeping ??= keepAll().catch(() => {}).finally(() => (keeping = null))));
});
async function keepAll() {
  const res = await fetch("/_next/static/offline.json", { cache: "no-store" });
  if (!res.ok) return;
  const list = await res.json();
  const cache = await caches.open(VERSION);
  const have = new Set((await cache.keys()).map((r) => new URL(r.url).pathname));
  const need = list.filter((u) => !have.has(u.split("?")[0]));
  const next = async () => {
    for (let u = need.shift(); u; u = need.shift()) {
      const r = await fetch(u, { priority: "low" }).catch(() => null);
      if (r?.ok) await cache.put(u, r);
    }
  };
  await Promise.all([next(), next(), next()]);
}

async function sharedIn(req) {
  const to = (q) => Response.redirect("/open?from=share" + q, 303);
  try {
    const form = await req.formData();
    const files = form.getAll("files").filter((f) => typeof f !== "string" && f.size);
    const word = (k) => (typeof form.get(k) === "string" ? form.get(k) : "");
    await caches.delete(SHARED);
    const c = await caches.open(SHARED);
    await Promise.all(files.map((f, i) => c.put("/__share/" + i, new Response(f, { headers: { "Content-Type": f.type || "application/octet-stream" } }))));
    await c.put("/__share/about", new Response(JSON.stringify({ title: word("title"), text: word("text"), url: word("url"), names: files.map((f) => f.name || "shared"), types: files.map((f) => f.type) })));
    return to("");
  } catch {
    await caches.delete(SHARED);
    return to("&full=1");
  }
}
