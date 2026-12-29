import type { Config } from "@netlify/functions";

export default async (request: Request) => {
  if (!process.env.DATABASE_URL) {
    return Response.json({ error: "DATABASE_URL is not set on this site." }, { status: 503 });
  }
  const { handleApi } = await import("../../packages/web/dist-server/handler.js");
  return handleApi(request);
};

export const config: Config = { path: "/api/*" };
