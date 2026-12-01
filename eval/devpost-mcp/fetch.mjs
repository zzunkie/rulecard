// Reads the 41 compared hackathons through Devpost's official MCP with four read-only
// tools and saves each result to raw/<id>.json. The token stays in token.json.
import { readFileSync, writeFileSync, mkdirSync, existsSync, chmodSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MCP = "https://devpost.com/mcp";
const AUTH = "https://auth.devpost.com";
const TOOLS = ["get_hackathon_overview", "get_key_dates", "get_hackathon_rules", "get_submission_requirements"];
const ids = readFileSync(process.argv[2], "utf8").split(/\s+/).filter(Boolean);
const out = join(here, "raw");
mkdirSync(out, { recursive: true });
const tokenPath = join(here, "token.json");
let token = JSON.parse(readFileSync(tokenPath, "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function refresh() {
  const res = await fetch(`${AUTH}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: token.refresh_token, client_id: token.client_id, resource: MCP }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`refresh failed ${res.status}`);
  token = { ...token, ...body, obtained_at: new Date().toISOString() };
  writeFileSync(tokenPath, JSON.stringify(token));
  chmodSync(tokenPath, 0o600);
}

let session = null;
let nextId = 1;
async function rpc(method, params, notify = false) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers = { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: `Bearer ${token.access_token}`, "MCP-Protocol-Version": "2025-06-18" };
    if (session) headers["Mcp-Session-Id"] = session;
    const body = notify ? { jsonrpc: "2.0", method, params } : { jsonrpc: "2.0", id: nextId++, method, params };
    const res = await fetch(MCP, { method: "POST", headers, body: JSON.stringify(body) });
    if (res.status === 401 && attempt === 0) { await refresh(); continue; }
    if (res.headers.get("mcp-session-id")) session = res.headers.get("mcp-session-id");
    if (notify) return null;
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} HTTP ${res.status}: ${text.slice(0, 200)}`);
    if ((res.headers.get("content-type") || "").includes("text/event-stream")) {
      const data = text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter(Boolean);
      return JSON.parse(data[data.length - 1]);
    }
    return JSON.parse(text);
  }
}

await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "rulecard-measure", version: "0" } });
await rpc("notifications/initialized", {}, true);
let done = 0;
for (const id of ids) {
  const file = join(out, `${id}.json`);
  if (existsSync(file)) { done++; continue; }
  const result = { id, fetched_at: new Date().toISOString() };
  for (const tool of TOOLS) {
    try {
      const r = await rpc("tools/call", { name: tool, arguments: { hackathon: id } });
      result[tool] = r.result?.structuredContent ?? r.result ?? r.error;
      if (r.result?.isError) result[tool] = { error: r.result.content?.map((c) => c.text).join(" ") };
    } catch (error) {
      result[tool] = { error: error.message };
    }
    await sleep(800);
  }
  writeFileSync(file, JSON.stringify(result, null, 1));
  done++;
  const ok = TOOLS.filter((t) => !result[t]?.error).length;
  console.log(`${done}/${ids.length} ${id}: ${ok}/4 tools ok`);
}
