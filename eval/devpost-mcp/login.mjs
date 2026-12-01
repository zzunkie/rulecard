// One-time Devpost MCP sign-in for the read-only measurement. Registers a public client,
// prints the authorization URL, waits for the redirect on 127.0.0.1:8198 and stores the
// token in token.json (mode 600). The token itself is never printed.
import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { writeFileSync, chmodSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const AUTH = "https://auth.devpost.com";
const RESOURCE = "https://devpost.com/mcp";
const REDIRECT = "http://127.0.0.1:8198/callback";
const SCOPE = "mcp:tools mcp:read";

const b64url = (buf) => buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const reg = await fetch(`${AUTH}/oauth/register`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    client_name: "Rulecard measurement (local, read-only)",
    redirect_uris: [REDIRECT],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: SCOPE,
  }),
});
if (!reg.ok) { console.error("registration failed", reg.status, await reg.text()); process.exit(1); }
const client = await reg.json();

const verifier = b64url(randomBytes(32));
const challenge = b64url(createHash("sha256").update(verifier).digest());
const state = b64url(randomBytes(16));
const url = new URL(`${AUTH}/oauth/authorize`);
for (const [k, v] of Object.entries({ response_type: "code", client_id: client.client_id, redirect_uri: REDIRECT, scope: SCOPE, state, code_challenge: challenge, code_challenge_method: "S256", resource: RESOURCE })) url.searchParams.set(k, v);
writeFileSync(join(here, "authorize-url.txt"), url.href + "\n");
console.log("authorization URL written to authorize-url.txt");

const server = createServer(async (req, res) => {
  const u = new URL(req.url, REDIRECT);
  if (u.pathname !== "/callback") { res.writeHead(404).end(); return; }
  if (u.searchParams.get("state") !== state) { res.writeHead(400).end("state mismatch"); return; }
  const code = u.searchParams.get("code");
  if (!code) { res.writeHead(400).end(`no code: ${u.searchParams.get("error") || ""}`); console.error("no code", u.searchParams.get("error")); server.close(); return; }
  const tok = await fetch(`${AUTH}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, client_id: client.client_id, code_verifier: verifier, resource: RESOURCE }),
  });
  const body = await tok.json().catch(() => ({}));
  if (!tok.ok || !body.access_token) {
    res.writeHead(500).end("token exchange failed");
    console.error("token exchange failed", tok.status, Object.keys(body));
    server.close();
    return;
  }
  const path = join(here, "token.json");
  writeFileSync(path, JSON.stringify({ client_id: client.client_id, ...body, obtained_at: new Date().toISOString() }));
  chmodSync(path, 0o600);
  res.writeHead(200, { "Content-Type": "text/plain" }).end("Signed in. You can close this tab.");
  console.log("token stored; scopes:", body.scope || "(not stated)", "expires_in:", body.expires_in ?? "(not stated)");
  server.close();
});
server.listen(8198, "127.0.0.1", () => console.log("waiting for the redirect on", REDIRECT));
