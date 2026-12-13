// Vercel entry point: Vercel runs the Hono app exported here as a serverless function.
// For local development use `npm run dev` (src/local.ts) instead.
import { buildApp } from "./build.js";
import { loadConfig } from "./config.js";

export default buildApp(loadConfig());
