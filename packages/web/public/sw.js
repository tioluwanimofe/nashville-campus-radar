// Lets the app open without a connection. It saves only the page itself; events
// are saved by src/web/lib/offline.ts, and nothing under /api is touched here.
const SHELL = "radar-shell-v1";

// Save a page together with every file it needs, and only then make it the
// offline copy, so a half-finished update can't break offline use.
async function saveShell(response) {
	const html = await response.clone().text();
	const cache = await caches.open(SHELL);
	const files = [...html.matchAll(/(?:src|href)="(\/(?:assets|images)\/[^"]+|\/site\.webmanifest)"/g)].map((m) => m[1]);
	files.push("/images/logo-mark.png");
	for (const file of new Set(files)) {
		if (await cache.match(file)) continue;
		const res = await fetch(file);
		// A missing file comes back as the home page, which must never be saved as a script
		if (!res.ok || (res.headers.get("content-type") || "").includes("text/html")) throw new Error(`Couldn't save ${file}`);
		await cache.put(file, res);
	}
	await cache.put("/", response);
	for (const key of await cache.keys()) {
		const { pathname } = new URL(key.url);
		if (pathname.startsWith("/assets/") && !files.includes(pathname)) await cache.delete(key);
	}
}

self.addEventListener("install", (event) => {
	event.waitUntil(fetch("/", { cache: "no-store" }).then(saveShell).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
	event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
	const { request } = event;
	const url = new URL(request.url);
	if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

	if (request.mode === "navigate") {
		event.respondWith(
			fetch(request)
				.then((res) => {
					if (res.ok) event.waitUntil(saveShell(res.clone()).catch(() => {}));
					return res;
				})
				.catch(async () => (await caches.match("/")) || Response.error()),
		);
		return;
	}
	// File names in /assets change whenever their contents do, so a saved copy is always right
	if (url.pathname.startsWith("/assets/")) {
		event.respondWith(caches.match(url.pathname).then((hit) => hit || fetch(request)));
		return;
	}
	event.respondWith(fetch(request).catch(async () => (await caches.match(url.pathname)) || Response.error()));
});
