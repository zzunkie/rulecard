// Build the public Rulecard files for one call folder.
// Usage: node tools/build-rulecard.mjs calls/<slug> [--check]
// Reads <folder>/rulecard.json and the documents it lists, checks it, then writes
// <slug>_rulecard.network.json, agent-manifest.json and links.json into the folder.
// With --check it only runs the checks.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildBundle, checkCard } from "../lib/rulecard-build.js";

const folder = process.argv[2];
const checkOnly = process.argv.includes("--check");
if (!folder) {
  console.error("Usage: node tools/build-rulecard.mjs calls/<slug> [--check]");
  process.exit(2);
}
const card = JSON.parse(readFileSync(join(folder, "rulecard.json"), "utf8"));
const slug = card.call.slug;
const missing = card.documents.filter((d) => !existsSync(join(folder, d.file)));
if (missing.length) {
  console.error(`${slug}: missing document files: ${missing.map((d) => d.file).join(", ")}`);
  process.exit(1);
}
const docs = Object.fromEntries(card.documents.map((d) => [d.id, readFileSync(join(folder, d.file), "utf8").trim()]));
const errors = checkCard(card, docs);
if (errors.length) {
  console.error(`${slug}: ${errors.length} problem(s)\n${errors.join("\n")}`);
  process.exit(1);
}
if (checkOnly) {
  console.log(`${slug}: ok`);
  process.exit(0);
}
// The call sites serve callsite/site-actions.js, so their Rulecards offer check_quote.
const bundle = buildBundle(card, docs, { quoteCheck: true });
writeFileSync(join(folder, `${bundle.name}.network.json`), JSON.stringify(bundle.network, null, 2) + "\n");
writeFileSync(join(folder, "agent-manifest.json"), JSON.stringify(bundle.manifest, null, 2) + "\n");
writeFileSync(join(folder, "links.json"), JSON.stringify(bundle.links, null, 2) + "\n");
console.log(`wrote ${bundle.name}.network.json, agent-manifest.json, links.json in ${folder}`);
