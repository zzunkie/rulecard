// Write the folder Rulecard Builder downloads for a Rulecard, with the builder code and
// files of dist/<env>/builder (builder/builder.js, bundleFiles).
// Usage: node tools/bundle.mjs <env> <rulecard.json> <out-dir>
// The documents are read from the files the Rulecard names, next to rulecard.json.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [env, cardFile, outDir] = process.argv.slice(2);
if (!env || !cardFile || !outDir) {
  console.error("Usage: node tools/bundle.mjs <env> <rulecard.json> <out-dir>   (run node tools/assemble.mjs <env> first)");
  process.exit(2);
}
const site = join(root, "dist", env, "builder");
const { bundleFiles } = await import(pathToFileURL(join(site, "builder.js")).href);
const card = JSON.parse(readFileSync(cardFile, "utf8"));
const docs = Object.fromEntries(card.documents.map((d) => [d.id, readFileSync(join(dirname(cardFile), d.file), "utf8")]));
const files = await bundleFiles(card, docs, async (path) => readFileSync(join(site, path), "utf8"));
for (const file of files) {
  mkdirSync(dirname(join(outDir, file.name)), { recursive: true });
  writeFileSync(join(outDir, file.name), file.text);
}
console.log(`wrote ${files.length} files to ${outDir}`);
