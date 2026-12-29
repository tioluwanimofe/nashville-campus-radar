import type { Config } from "@netlify/functions";

/**
 * Scans every campus on its own. This keeps events fresh and stops the free
 * database from sitting idle long enough to be archived.
 */
export default async (request: Request) => {
  const { handleSchedule } = await import("../../packages/web/dist-server/handler.js");
  const started = await handleSchedule(process.env.URL ?? new URL(request.url).origin);
  console.log(`Automatic scan started for ${started} sources`);
};

// Odd days of the month at 11:00 UTC: 5 AM in Nashville in winter, 6 AM in summer.
export const config: Config = { schedule: "0 11 */2 * *" };
