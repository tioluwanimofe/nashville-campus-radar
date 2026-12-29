/**
 * Campus events are local to Nashville, but serverless hosts run in UTC. Pinning
 * the zone makes "today" and AI-extracted local times mean Nashville time.
 * Import this before anything that builds a Date from a local string.
 */
process.env.TZ = "America/Chicago";

/** YYYY-MM-DD for the current day in Nashville. */
export function todayInNashville(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
