// Assemble the deployable sites for one environment in sites.json.
// Usage: node tools/assemble.mjs <env>      e.g. node tools/assemble.mjs local
// Writes dist/<env>/<slug>/ for each call (Rulecard files, official page, runtime)
// and dist/<env>/desk/ (the applicant page, its agent network and runtime).
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { deskHocon, deskManifest, NETWORK as DESK_NETWORK } from "../desk/network.mjs";
import { builderHocon, builderManifest, NETWORK as BUILDER_NETWORK } from "../builder/network.mjs";
import { labHocon, labManifest, loopBundle, NETWORK as LAB_NETWORK } from "../lab/network.mjs";
import { callPage } from "../lib/call-page.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = process.argv[2];
const sites = JSON.parse(readFileSync(join(root, "sites.json"), "utf8"));
if (!env || !sites[env]) {
  console.error(`Usage: node tools/assemble.mjs <env>   (envs in sites.json: ${Object.keys(sites).join(", ")})`);
  process.exit(2);
}
const config = sites[env];
const out = join(root, "dist", env);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Our own sites run on the environment's model router without a visitor key (spec
// section 4, "Default inference"; router/). A Rulecard downloaded from the builder keeps
// the default router, and so do the lab's fixtures.
const DEFAULT_ROUTER = { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" };
const withRouter = (manifest) => (config.router
  ? { ...manifest, llm_router: { base_url: config.router, mock: false, publisher_funded: true, byok_router: DEFAULT_ROUTER.byok_router } }
  : manifest);
const writeManifest = (file, manifest) => writeFileSync(file, JSON.stringify(withRouter(manifest), null, 2) + "\n");

const run = (script, args) => execFileSync(process.execPath, [join(root, script), ...args], { stdio: "inherit" });
// Calls
const deskCalls = [];
const labCalls = [];
for (const [slug, base] of Object.entries(config.calls)) {
  const src = join(root, "calls", slug);
  run("tools/build-rulecard.mjs", [src]);
  const card = JSON.parse(readFileSync(join(src, "rulecard.json"), "utf8"));
  const network = `${slug}_rulecard`;
  const networkUrl = new URL(network, base).href;
  const dest = join(out, slug);
  cpSync(src, dest, { recursive: true });
  cpSync(join(root, "runtime"), join(dest, "runtime"), { recursive: true });
  cpSync(join(root, "callsite", "site.js"), join(dest, "site.js"));
  // check_quote, on the page and through the action bridge for partner sites.
  for (const file of ["site-actions.js", "quote-check.js"]) cpSync(join(root, "callsite", file), join(dest, file));
  mkdirSync(join(dest, "bridge"), { recursive: true });
  cpSync(join(root, "callsite", "bridge-actions.js"), join(dest, "bridge", "bridge-actions.js"));
  cpSync(join(root, "callsite", "page.css"), join(dest, "page.css"));
  cpSync(join(root, "templates", "assistant.css"), join(dest, "assistant.css"));
  // A recorded answer from the live site, shown on the page without an AI key.
  const recordedFile = join(src, "recorded-answer.html");
  const docs = Object.fromEntries(card.documents.map((d) => [d.id, readFileSync(join(src, d.file), "utf8")]));
  const recorded = existsSync(recordedFile) ? readFileSync(recordedFile, "utf8") : "";
  writeFileSync(join(dest, "index.html"), callPage(card, { docs, network, networkUrl, recorded, fictional: !card.call.unofficial, funded: true }));
  rmSync(join(dest, "recorded-answer.html"), { force: true });
  writeManifest(join(dest, "agent-manifest.json"), JSON.parse(readFileSync(join(dest, "agent-manifest.json"), "utf8")));
  // Run the starter repository's build check on the Rulecard too. The network JSON is
  // valid HOCON, and the script also writes the discovery files next to the manifest.
  writeFileSync(join(dest, `${network}.hocon`), readFileSync(join(dest, `${network}.network.json`), "utf8"));
  run("scripts/build_network.mjs", [join(dest, `${network}.hocon`), "--manifest", join(dest, "agent-manifest.json"), "--runtime", join(dest, "runtime")]);
  // The desk lists at most four calls: the runtime asks at most four other sites per question.
  if (!config.desk_calls || config.desk_calls.includes(slug)) deskCalls.push({ url: networkUrl, title: card.call.title, card });
  if (!card.call.unofficial) labCalls.push({ url: networkUrl, title: card.call.title });
}

// Desk
const desk = join(out, "desk");
mkdirSync(desk, { recursive: true });
for (const file of ["index.html", "desk.js", "site.js", "site-actions.js", "styles.css", "examples.json"]) cpSync(join(root, "desk", file), join(desk, file));
cpSync(join(root, "lib"), join(desk, "lib"), { recursive: true });
cpSync(join(root, "runtime"), join(desk, "runtime"), { recursive: true });
cpSync(join(root, "templates", "assistant.css"), join(desk, "assistant.css"));
// The three app sites link to each other from the tabs at the top of each page.
const suiteLinks = (file) => writeFileSync(file, readFileSync(file, "utf8").replaceAll("{desk_url}", config.desk).replaceAll("{builder_url}", config.builder).replaceAll("{lab_url}", config.lab).replaceAll("{harborline_url}", config.calls.harborline || config.desk));
suiteLinks(join(desk, "index.html"));
writeFileSync(join(desk, "calls.json"), JSON.stringify(deskCalls, null, 2) + "\n");
writeFileSync(join(desk, `${DESK_NETWORK}.hocon`), deskHocon(deskCalls));
writeManifest(join(desk, "agent-manifest.json"), deskManifest(deskCalls));
writeFileSync(join(desk, "links.json"), JSON.stringify({ version: 1, networks: { [DESK_NETWORK]: {} } }, null, 2) + "\n");
run("scripts/build_network.mjs", [join(desk, `${DESK_NETWORK}.hocon`), "--manifest", join(desk, "agent-manifest.json"), "--runtime", join(desk, "runtime")]);
if (!existsSync(join(desk, `${DESK_NETWORK}.network.json`))) {
  console.error("The desk network was not written.");
  process.exit(1);
}
// Builder (organizer tool)
const builder = join(out, "builder");
mkdirSync(builder, { recursive: true });
for (const file of ["index.html", "builder.js", "builder.css", "site.js", "site-actions.js"]) cpSync(join(root, "builder", file), join(builder, file));
suiteLinks(join(builder, "index.html"));
cpSync(join(root, "desk", "styles.css"), join(builder, "styles.css"));
cpSync(join(root, "desk", "examples.json"), join(builder, "applicants.json"));
cpSync(join(root, "lib"), join(builder, "lib"), { recursive: true });
cpSync(join(root, "runtime"), join(builder, "runtime"), { recursive: true });
// The files a downloaded Rulecard shares with the call sites (builder/builder.js,
// bundleFiles), as [path in the download, path on the builder site].
cpSync(join(root, "callsite"), join(builder, "callsite"), { recursive: true });
cpSync(join(root, "templates", "assistant.css"), join(builder, "assistant.css"));
const listFiles = (dir, base) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? listFiles(join(dir, d.name), `${base}/${d.name}`) : [`${base}/${d.name}`]);
writeFileSync(join(builder, "bundle-files.json"), JSON.stringify([
  ["site.js", "callsite/site.js"],
  ["page.css", "callsite/page.css"],
  ["assistant.css", "assistant.css"],
  ["site-actions.js", "callsite/site-actions.js"],
  ["quote-check.js", "callsite/quote-check.js"],
  ["bridge/bridge-actions.js", "callsite/bridge-actions.js"],
  ["bridge/action-bridge.html", "bridge/action-bridge.html"],
  ...listFiles(join(root, "runtime"), "runtime").sort().map((f) => [f, f]),
], null, 2) + "\n");
const examples = {};
for (const slug of Object.keys(config.calls)) {
  const card = JSON.parse(readFileSync(join(root, "calls", slug, "rulecard.json"), "utf8"));
  // The page order of a call's website: overview first.
  const ranked = card.documents.every((d) => d.rank != null);
  const docs = ranked ? [...card.documents].sort((a, b) => b.rank - a.rank) : card.documents;
  examples[slug] = { title: card.call.title, documents: docs.map((d) => ({ id: d.id, title: d.title, text: readFileSync(join(root, "calls", slug, d.file), "utf8").trim() })) };
  // A draft the assistant saved for this example in a live run, so the review can be tried without an AI key.
  const recorded = join(root, "builder", "recorded", `${slug}.json`);
  if (existsSync(recorded)) examples[slug].recorded = JSON.parse(readFileSync(recorded, "utf8"));
}
writeFileSync(join(builder, "examples.json"), JSON.stringify(examples, null, 2) + "\n");
writeFileSync(join(builder, `${BUILDER_NETWORK}.hocon`), builderHocon());
writeManifest(join(builder, "agent-manifest.json"), builderManifest());
writeFileSync(join(builder, "links.json"), JSON.stringify({ version: 1, networks: { [BUILDER_NETWORK]: {} } }, null, 2) + "\n");
run("scripts/build_network.mjs", [join(builder, `${BUILDER_NETWORK}.hocon`), "--manifest", join(builder, "agent-manifest.json"), "--runtime", join(builder, "runtime")]);

// Interop Lab and its fixtures (spec section 6: invalid network, cycle, budget, denied origin)
if (config.lab && config.fixtures) {
  const fx = config.fixtures;
  const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
  // A copy of a call's Rulecard under another network name and title.
  const copyCall = (slug, name, brand, edit = (m) => m, editNetwork = (n) => n) => {
    const dest = join(out, "fixtures", name);
    const src = join(out, slug);
    mkdirSync(dest, { recursive: true });
    const manifest = JSON.parse(readFileSync(join(src, "agent-manifest.json"), "utf8"));
    const network = JSON.parse(readFileSync(join(src, `${slug}_rulecard.network.json`), "utf8"));
    writeJson(join(dest, `${name}.network.json`), editNetwork(network));
    manifest.brand = brand;
    manifest.llm_router = DEFAULT_ROUTER;
    manifest.networks[0].name = name;
    manifest.networks[0].hocon = `./${name}.network.json`;
    writeJson(join(dest, "agent-manifest.json"), edit(manifest));
    writeJson(join(dest, "links.json"), { version: 1, networks: { [name]: {} } });
    return new URL(name, fx[name.replace(/_rulecard$/, "")]).href;
  };
  // Invalid: the front agent names an officer the network does not define.
  const brokenUrl = copyCall("lantern", "broken_rulecard", "Broken Call", (m) => m, (n) => { n.tools[0].tools.push("missing_officer"); return n; });
  const mirrorUrl = copyCall("lantern", "mirror_rulecard", "Lantern Indie Game Jam (copy)");
  const deniedUrl = copyCall("riverton", "denied_rulecard", "Denied Call");
  // A asks B, B asks C, C asks A. The runtime never offers a site a call back to the
  // site that just called it, so a cycle needs three sites to reach its cycle check.
  const loopA = new URL("loop_a", fx.loop_a).href;
  const loopB = new URL("loop_b", fx.loop_b).href;
  const loopC = new URL("loop_c", fx.loop_c).href;
  for (const [name, title, other] of [["loop_a", "Loop A", loopB], ["loop_b", "Loop B", loopC], ["loop_c", "Loop C", loopA]]) {
    const dest = join(out, "fixtures", name);
    mkdirSync(dest, { recursive: true });
    const bundle = loopBundle(name, title, other);
    writeJson(join(dest, `${name}.network.json`), bundle.network);
    writeJson(join(dest, "agent-manifest.json"), bundle.manifest);
    writeJson(join(dest, "links.json"), bundle.links);
  }
  // A short page at each fixture's root says what the origin is for.
  const loopText = "one of three networks that call each other in a cycle: Loop A asks Loop B, Loop B asks Loop C, and Loop C asks Loop A.";
  const fixturePages = {
    broken_rulecard: "an invalid agent network: its front agent names an officer the network does not define.",
    mirror_rulecard: "a copy of Lantern's Rulecard under another name. Interop Lab asks it as a fifth Rulecard, one more than the runtime's limit of four cross-site calls per question.",
    denied_rulecard: "a copy of Riverton's Rulecard on an origin that Interop Lab's peer policy does not allow.",
    loop_a: loopText, loop_b: loopText, loop_c: loopText,
  };
  for (const [name, text] of Object.entries(fixturePages)) {
    writeFileSync(join(out, "fixtures", name, "index.html"), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name} · Interop Lab fixture</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem;color:#1a1a1a;background:#fff}</style>
</head>
<body>
<h1>${name}</h1>
<p>This origin is a test fixture for <a href="${config.lab}">Interop Lab</a>. It publishes ${text}</p>
<p>Files: <a href="agent-manifest.json">agent-manifest.json</a>, <a href="${name}.network.json">${name}.network.json</a>, <a href="links.json">links.json</a></p>
</body>
</html>
`);
  }
  const lab = join(out, "lab");
  mkdirSync(lab, { recursive: true });
  for (const file of ["index.html", "lab.js", "lab.css", "site.js"]) cpSync(join(root, "lab", file), join(lab, file));
  suiteLinks(join(lab, "index.html"));
  cpSync(join(root, "desk", "styles.css"), join(lab, "styles.css"));
  cpSync(join(root, "runtime"), join(lab, "runtime"), { recursive: true });
  cpSync(join(root, "templates", "assistant.css"), join(lab, "assistant.css"));
  const labTools = [
    ...labCalls,
    { url: mirrorUrl, title: "Lantern Indie Game Jam (copy)" },
    { url: brokenUrl, title: "Broken Call" },
    { url: loopA, title: "Loop A" },
    { url: deniedUrl, title: "Denied Call" },
  ];
  writeFileSync(join(lab, `${LAB_NETWORK}.hocon`), labHocon(labTools));
  writeManifest(join(lab, "agent-manifest.json"), labManifest(new URL(fx.denied).origin));
  writeJson(join(lab, "links.json"), { version: 1, networks: { [LAB_NETWORK]: {} } });
  run("scripts/build_network.mjs", [join(lab, `${LAB_NETWORK}.hocon`), "--manifest", join(lab, "agent-manifest.json"), "--runtime", join(lab, "runtime")]);
}

// On the router, the networks name the model it runs, so the runtime's "In use" line in
// AI model settings matches the page. Otari sign-in still picks its own model.
if (config.router) {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? (d.name === "runtime" || d.name === "fixtures" ? [] : walk(join(dir, d.name))) : [join(dir, d.name)]);
  for (const file of walk(out).filter((f) => f.endsWith(".network.json"))) {
    const text = readFileSync(file, "utf8");
    if (text.includes('"alibaba/qwen3.8-flash"')) writeFileSync(file, text.replaceAll('"alibaba/qwen3.8-flash"', '"anthropic/claude-haiku-5-5"'));
  }
}

// Hosts other than the local server get the headers serve_site.mjs sends: CORS on the
// public files, the sandbox worker's Content-Security-Policy, and no stale caches.
if (env !== "local") {
  const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cache-Control", value: "no-cache" }];
  const vercel = {
    cleanUrls: false,
    headers: [
      { source: "/(.*)", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/agent-manifest.json", headers: cors },
      { source: "/links.json", headers: cors },
      { source: "/agent-mcp.json", headers: cors },
      { source: "/(.*)\\.network\\.json", headers: cors },
      { source: "/.well-known/(.*)", headers: cors },
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
    ],
  };
  const siteDirs = [...readdirSync(out).filter((d) => d !== "fixtures").map((d) => join(out, d)), ...(existsSync(join(out, "fixtures")) ? readdirSync(join(out, "fixtures")).map((d) => join(out, "fixtures", d)) : [])];
  for (const dir of siteDirs) {
    writeFileSync(join(dir, "vercel.json"), JSON.stringify(vercel, null, 2) + "\n");
    // `vercel link` writes .env.local with a token; it must never be uploaded.
    writeFileSync(join(dir, ".vercelignore"), ".env*\n.vercel\n");
  }
}

console.log(`assembled ${Object.keys(config.calls).length} calls, the desk, the builder${config.lab ? " and the lab" : ""} in dist/${env}`);
