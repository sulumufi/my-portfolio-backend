// Vercel entry point: Vercel runs the Hono app exported here as a serverless function.
// Vercel only accepts an entry file that imports "hono" itself, hence the wrapper app.
// For local development use `npm run dev` (src/local.ts) instead.
import { Hono } from "hono";
import { buildApp } from "./build.js";
import { loadConfig } from "./config.js";

const app = new Hono();
app.route("/", buildApp(loadConfig()));

export default app;
