/**
 * Bundles the API into one plain JS file for Netlify Functions. The hosted build
 * only talks to a remote database, so the native SQLite driver is swapped for
 * libSQL's HTTP client. Local dev keeps the normal client and file databases.
 */
const result = await Bun.build({
  entrypoints: [`${import.meta.dirname}/handler.ts`],
  outdir: `${import.meta.dirname}/../dist-server`,
  target: "node",
  format: "esm",
  plugins: [
    {
      name: "libsql-http",
      setup(build) {
        build.onResolve({ filter: /^@libsql\/client$/ }, () => ({
          path: Bun.resolveSync("@libsql/client/web", import.meta.dirname),
        }));
      },
    },
  ],
});
if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}
console.log("API bundle written to packages/web/dist-server/handler.js");
export {};
