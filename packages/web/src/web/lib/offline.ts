import { useSyncExternalStore } from "react";

/**
 * Keeps the last events each screen loaded, so the app is still useful with no
 * signal. Only public event lists are saved, never anything from Admin.
 */
const CACHE = "radar-events-v1";
const KEEP = 30;
const SAVED = /\/api\/rpc\/events\/(today|feed|discover|stats)$/;
const STAMP = "x-saved-at";

export type Freshness = { ok: true } | { ok: false; savedAt: number | null };

let state: Freshness = { ok: true };
const listeners = new Set<() => void>();
function set(next: Freshness) {
  state = next;
  for (const l of listeners) l();
}

/** Whether what's on screen came from the server, or from the last saved copy. */
export function useFreshness(): Freshness {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

async function save(key: string, res: Response) {
  const cache = await caches.open(CACHE);
  const headers = new Headers({ "content-type": res.headers.get("content-type") ?? "application/json" });
  headers.set(STAMP, String(Date.now()));
  await cache.delete(key); // so the newest copy is last
  await cache.put(key, new Response(await res.text(), { headers }));
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - KEEP)).map((k) => cache.delete(k)));
}

export async function fetchWithSaved(request: Request, init?: RequestInit): Promise<Response> {
  const url = new URL(request.url);
  if (!("caches" in window) || !SAVED.test(url.pathname)) return fetch(request, init);

  const input = request.method === "GET" ? url.search : await request.clone().text();
  const key = `/saved${url.pathname}?${encodeURIComponent(input)}`;
  const main = !url.pathname.endsWith("/stats"); // the counts in the header don't decide the notice

  let failure: unknown;
  try {
    const res = await fetch(request, init);
    if (res.status < 500) {
      if (res.ok) void save(key, res.clone()).catch(() => {});
      if (main) set({ ok: true });
      return res;
    }
    failure = res;
  } catch (err) {
    if (request.signal.aborted) throw err;
    failure = err;
  }

  const saved = await caches.open(CACHE).then((c) => c.match(key)).catch(() => undefined);
  if (main) set({ ok: false, savedAt: saved ? Number(saved.headers.get(STAMP)) : null });
  if (saved) return saved;
  if (failure instanceof Response) return failure;
  throw failure;
}
