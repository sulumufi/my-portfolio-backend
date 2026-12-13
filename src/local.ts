// Local entry point: runs the app on a Node HTTP server. Vercel uses src/index.ts instead.
import { serve } from "@hono/node-server";
import { buildApp } from "./build.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
const server = serve({ fetch: buildApp(config).fetch, port: config.PORT }, (info) => {
  console.info(`[server] career-metro-rag listening on http://localhost:${info.port} (responder: ${config.RESPONDER})`);
});

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
