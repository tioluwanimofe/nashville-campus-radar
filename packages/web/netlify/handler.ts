import "../src/api/lib/time";
import { and, eq, ne, sql } from "drizzle-orm";
import app from "../src/api";
import { db } from "../src/api/database";
import { sources } from "../src/api/database/schema";
import { isAdminKey } from "../src/api/lib/admin";
import { scanSources, setScanDispatcher } from "../src/api/lib/scan";
import { TABLES } from "./tables";

/** A brand-new database gets its tables on the first request. */
let ready: Promise<void> | null = null;
function ensureTables() {
  ready ??= (async () => {
    for (const statement of TABLES) await db.run(sql.raw(statement));
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

/** Hands a scan to the background function, which has 15 minutes to finish. */
async function sendToBackground(origin: string, sourceIds: number[], adminKey: string) {
  const res = await fetch(`${origin}/scan`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-admin-key": adminKey },
    body: JSON.stringify({ sourceIds }),
  });
  if (!res.ok) throw new Error(`Could not start the scan (HTTP ${res.status})`);
}

export async function handleApi(request: Request): Promise<Response> {
  await ensureTables();
  const { origin } = new URL(request.url);
  setScanDispatcher((sourceIds, adminKey) => sendToBackground(origin, sourceIds, adminKey));
  return app.fetch(request);
}

export async function handleScan(request: Request): Promise<void> {
  if (!isAdminKey(request.headers.get("x-admin-key"))) return;
  const body = (await request.json()) as { sourceIds?: unknown };
  if (!Array.isArray(body.sourceIds)) return;
  await ensureTables();
  await scanSources(body.sourceIds.filter((id): id is number => Number.isInteger(id)));
}

/** The automatic scan: every enabled campus source. Returns how many it started. */
export async function handleSchedule(origin: string): Promise<number> {
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) throw new Error("ADMIN_KEY is not set, so the automatic scan cannot run");
  await ensureTables();
  const rows = await db
    .select({ id: sources.id })
    .from(sources)
    .where(and(eq(sources.enabled, true), ne(sources.kind, "user")));
  if (rows.length > 0) await sendToBackground(origin, rows.map((row) => row.id), adminKey);
  return rows.length;
}
