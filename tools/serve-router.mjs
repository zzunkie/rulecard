// Serves the model router (router/) on http://127.0.0.1:8113 for a local test.
// Usage: ANTHROPIC_API_KEY=... node tools/serve-router.mjs
// The local sites' origins (ports 8100 to 8106 and 8114 to 8116) are allowed alongside the live ones.
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { Router } from "../router/lib/router.js";

const PORT = 8113;
process.env.EXTRA_ORIGINS ||= [...Array.from({ length: 7 }, (_, i) => `http://127.0.0.1:${8100 + i}`), "http://127.0.0.1:8114", "http://127.0.0.1:8115", "http://127.0.0.1:8116"].join(",");
const router = new Router();

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname !== "/api/v1/chat/completions") {
    res.writeHead(404).end();
    return;
  }
  const controller = new AbortController();
  res.on("close", () => controller.abort());
  const request = new Request(url, {
    method: req.method,
    headers: Object.entries(req.headers).filter(([, v]) => typeof v === "string"),
    body: req.method === "POST" ? Readable.toWeb(req) : undefined,
    duplex: "half",
    signal: controller.signal,
  });
  const response = req.method === "OPTIONS" ? router.options(request) : await router.post(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) Readable.fromWeb(response.body).pipe(res);
  else res.end();
}).listen(PORT, "127.0.0.1", () => console.log(`router on http://127.0.0.1:${PORT}/api/v1`));
