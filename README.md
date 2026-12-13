# career-metro-rag

Backend for the Career Metro "Station Master" chat. Design: [docs/backend-rag-design.md](docs/backend-rag-design.md).

**Status:** the HTTP service and the RAG responder are done. `RESPONDER=mock` gives canned answers for UI work;
`RESPONDER=rag` embeds the question, runs hybrid search in Supabase (`match_chunks`) and streams a Gemini answer
with map actions. The vectors are loaded by the separate local `embedding-workload` project.

## Run

```bash
cp .env.example .env
npm install
npm run dev        # http://localhost:8787, reloads on change
npm test
npm run build && npm start
```

```bash
curl -N localhost:8787/chat -H 'content-type: application/json' \
  -d '{"question":"Tell me about the MCP framework","history":[]}'
```

## API

| Route | |
|---|---|
| `GET /health` | `{"ok":true}` |
| `POST /chat` | Body `{question, history}` → `application/x-ndjson` stream of `ChatEvent`s, always ending in `{"t":"done"}`. `400` bad body, `401` missing/wrong `X-Backend-Secret` (when `BACKEND_SECRET` is set), `429` rate-limited; error bodies are `{"error": "..."}` |

The contract (`src/contract.ts`) matches the site's `src/lib/chatTypes.ts`. Keep them in step.

## Layout

```
src/
  index.ts             Vercel entry: default-exports the app
  local.ts             local entry: Node HTTP server (npm run dev / start)
  build.ts             builds the app from config (picks mock or rag responder)
  http.ts              Hono app: /health, /chat (auth → validate → rate-limit → stream)
  config.ts            env parsing with zod
  contract.ts          ChatRequest schema, ChatEvent type, tool-input validators
  catalog.ts           line and station ids the map understands
  chat/responder.ts    Responder interface
  chat/mockResponder.ts
  chat/ragResponder.ts embed → retrieve → Gemini stream with show_line / show_station, model fallback
  chat/prompt.ts       system prompt, context formatting
  rag/embed.ts         question embeddings (KEEP IN SYNC with embedding-workload)
  rag/retrieve.ts      supabase.rpc('match_chunks')
  lib/ndjson.ts        NDJSON streaming response
  lib/rateLimit.ts     in-memory per-visitor + daily limiter
test/                  vitest (offline: Gemini and Supabase are faked)
```

## Deploy (Vercel)

See [docs/DEPLOY.md](docs/DEPLOY.md): import the repo, add the environment variables, redeploy.
