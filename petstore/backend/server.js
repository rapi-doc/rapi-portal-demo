// Starts the demo's API: node backend/server.js. PORT (4010) and HOST (127.0.0.1) say where;
// RAPIDOC_MOCK_ISSUER and RAPIDOC_MOCK_AUDIENCE whose tokens it accepts (default: the demo's own Auth0).
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";

const port = Number(process.env.PORT || 4010);
const hostname = process.env.HOST || "127.0.0.1";
const app = await createApp({
  issuer: process.env.RAPIDOC_MOCK_ISSUER || undefined,
  audience: process.env.RAPIDOC_MOCK_AUDIENCE || undefined,
  log: (line) => console.log(line),
});
serve({ fetch: app.fetch, port, hostname }, () => console.log(`Petstore API on http://${hostname}:${port}`));
