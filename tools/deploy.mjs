// Deploy dist/<env> to Vercel, one project per site, named after each site's host in
// sites.json (https://rulecard-desk.vercel.app/ → project rulecard-desk).
// Usage: node tools/deploy.mjs prod [site ...]
import { readFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SCOPE = "zzunkies-projects";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [env, ...only] = process.argv.slice(2);
const config = JSON.parse(readFileSync(join(root, "sites.json"), "utf8"))[env];
if (!config || env === "local") {
  console.error("Usage: node tools/deploy.mjs <env> [site ...]   (not local)");
  process.exit(2);
}
const out = join(root, "dist", env);
const fixtureDirs = { broken: "broken_rulecard", loop_a: "loop_a", loop_b: "loop_b", loop_c: "loop_c", mirror: "mirror_rulecard", denied: "denied_rulecard" };
const sites = [
  ["desk", config.desk, join(out, "desk")],
  ["builder", config.builder, join(out, "builder")],
  ["lab", config.lab, join(out, "lab")],
  ...Object.entries(config.calls).map(([slug, url]) => [slug, url, join(out, slug)]),
  ...Object.entries(config.fixtures || {}).map(([key, url]) => [key, url, join(out, "fixtures", fixtureDirs[key])]),
];

const vercel = (args, cwd) => execFileSync("npx", ["-y", "vercel@latest", ...args, "--scope", SCOPE], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

for (const [key, url, dir] of sites) {
  if (only.length && !only.includes(key)) continue;
  if (!existsSync(dir)) { console.error(`${key}: ${dir} is missing; run tools/assemble.mjs ${env}`); process.exit(1); }
  const project = new URL(url).hostname.split(".")[0];
  if (!existsSync(join(dir, ".vercel", "project.json"))) {
    vercel(["link", "--yes", "--project", project], dir);
    // Inside this Git repository, linking also connects the project to GitHub, and every
    // push would then build the repository root. These sites deploy from the CLI only.
    try { vercel(["git", "disconnect", "--yes"], dir); } catch { /* not connected */ }
  }
  // `vercel link` saves a token in .env.local; remove it before anything is uploaded.
  rmSync(join(dir, ".env.local"), { force: true });
  if (!existsSync(join(dir, ".vercelignore"))) { console.error(`${key}: .vercelignore is missing; run tools/assemble.mjs ${env}`); process.exit(1); }
  const result = vercel(["deploy", "--prod", "--yes"], dir);
  const deployed = (result.match(/https:\/\/\S+\.vercel\.app/g) || []).pop();
  console.log(`${key}: ${project} -> ${deployed || "(no URL in output)"}`);
}
