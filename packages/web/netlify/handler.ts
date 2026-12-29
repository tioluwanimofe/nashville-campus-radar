import "../src/api/lib/time";
import { sql } from "drizzle-orm";
import app from "../src/api";
import { db } from "../src/api/database";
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

export async function handleApi(request: Request): Promise<Response> {
  await ensureTables();
  const { origin } = new URL(request.url);
  setScanDispatcher(async (sourceIds, adminKey) => {
    const res = await fetch(`${origin}/scan`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-admin-key": adminKey },
      body: JSON.stringify({ sourceIds }),
    });
    if (!res.ok) throw new Error(`Could not start the scan (HTTP ${res.status})`);
  });
  return app.fetch(request);
}

export async function handleScan(request: Request): Promise<void> {
  if (!isAdminKey(request.headers.get("x-admin-key"))) return;
  const body = (await request.json()) as { sourceIds?: unknown };
  if (!Array.isArray(body.sourceIds)) return;
  await ensureTables();
  await scanSources(body.sourceIds.filter((id): id is number => Number.isInteger(id)));
}
