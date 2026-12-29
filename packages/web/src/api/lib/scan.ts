import { and, eq, inArray } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";
import { runSource } from "./pipeline";

/**
 * Hosts with a short request limit (Netlify: 60s) register a dispatcher that
 * hands the scan to a background job. Without one, scans run in the request.
 */
type Dispatcher = (sourceIds: number[], adminKey: string) => Promise<void>;
let dispatcher: Dispatcher | null = null;

export function setScanDispatcher(next: Dispatcher | null) {
  dispatcher = next;
}

export type ScanResult = { background: boolean; sources: number };

export async function startScan(sourceIds: number[], adminKey: string): Promise<ScanResult> {
  if (dispatcher) {
    await dispatcher(sourceIds, adminKey);
    return { background: true, sources: sourceIds.length };
  }
  await scanSources(sourceIds);
  return { background: false, sources: sourceIds.length };
}

/** One source at a time, so we stay polite to the campus sites. */
export async function scanSources(sourceIds: number[]) {
  if (sourceIds.length === 0) return;
  const rows = await db
    .select()
    .from(schema.sources)
    .where(and(inArray(schema.sources.id, sourceIds), eq(schema.sources.enabled, true)));
  for (const source of rows) await runSource(source);
}
