import type { Config } from "@netlify/functions";

/** Runs scans in the background, where the limit is 15 minutes instead of 60 seconds. */
export default async (request: Request) => {
  const { handleScan } = await import("../../packages/web/dist-server/handler.js");
  await handleScan(request);
};

export const config: Config = { path: "/scan", method: "POST", background: true };
