// Check the organizer tool's drafting instructions against the four fictional calls.
//   node tools/eval-drafter.mjs prompts   writes eval/drafter/<slug>.prompt.md
//   node tools/eval-drafter.mjs score     reads eval/drafter/<slug>.<model>.out.md and scores it
// The prompt gives a model what the runtime would: the expanded instructions, the two
// website tools and the get_documents result. The answer is the save_draft arguments.
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { filterConfig } from "../runtime/kernel.js";
import { checkDraft, draftToCard, DRAFT_SCHEMA } from "../lib/draft.js";
import { evaluateCall } from "../lib/eligibility.js";
import { validateData } from "../runtime/actions.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "eval", "drafter");
const slugs = ["harborline", "northfield", "riverton", "lantern"];
const mode = process.argv[2];

function documentsOf(slug) {
  const card = JSON.parse(readFileSync(join(root, "calls", slug, "rulecard.json"), "utf8"));
  const ranked = card.documents.every((d) => d.rank != null);
  const docs = ranked ? [...card.documents].sort((a, b) => b.rank - a.rank) : card.documents;
  return { card, docs: docs.map((d) => ({ id: d.id, title: d.title, text: readFileSync(join(root, "calls", slug, d.file), "utf8").trim() })) };
}

if (mode === "prompts") {
  const net = JSON.parse(readFileSync(join(root, "dist", "local", "builder", "rulecard_builder.network.json"), "utf8"));
  const front = filterConfig(net).tools[0];
  const getDocs = "Read the call documents the organizer pasted on this page: each document's id, title and full text. Call it before drafting, and again when the organizer says they changed a document.";
  const saveDraft = "Save the draft Rulecard for the documents on this page. The page checks every quote word for word against the documents, every time zone and every country code. If it returns ok false, nothing was saved: fix each listed problem and save again. Saving again replaces the earlier draft.";
  for (const slug of slugs) {
    const { docs } = documentsOf(slug);
    const prompt = `Work only from this message. Do not browse, open files, run commands or contact any service.

You are playing the agent described below, inside a web page. Answer as that agent would at one step of its work.

## Your instructions
${front.instructions.trim()}

## Your tools
- website_get_documents: ${getDocs}
- website_save_draft: ${saveDraft}
  Its arguments follow this JSON Schema:
\`\`\`json
${JSON.stringify(DRAFT_SCHEMA)}
\`\`\`

## The conversation so far
Organizer: Read the documents on this page, find where they disagree and save a draft Rulecard.
You called website_get_documents. It returned:
\`\`\`json
${JSON.stringify({ documents: docs }, null, 2)}
\`\`\`

## What to return
Your next step is the website_save_draft call. Reply with only the JSON object you pass as its arguments, in one json code fence, and nothing else.
`;
    writeFileSync(join(dir, `${slug}.prompt.md`), prompt);
  }
  console.log(`wrote ${slugs.length} prompts in eval/drafter`);
} else if (mode === "score") {
  const outs = readdirSync(dir).filter((f) => f.endsWith(".out.md"));
  for (const file of outs.sort()) {
    const slug = file.split(".")[0];
    const { card, docs } = documentsOf(slug);
    const text = readFileSync(join(dir, file), "utf8");
    const json = (/```(?:json)?\s*([\s\S]*?)```/.exec(text) || [, text])[1];
    let draft;
    try { draft = JSON.parse(json); } catch (error) { console.log(`${file}: not JSON (${error.message})`); continue; }
    let schema = "ok";
    try { validateData(DRAFT_SCHEMA, draft); } catch (error) { schema = error.message; }
    const problems = checkDraft(draft, docs);
    const found = (draft.conflicts || []).map((c) => `${c.field}: ${c.item} [${c.between.map((b) => b.doc).join(" vs ")}]`);
    const expected = card.conflicts.map((c) => `${c.field}: ${c.item} [${c.between.map((b) => b.doc).join(" vs ")}]`);
    console.log(`\n=== ${file}\nschema: ${schema}\nproblems (${problems.length}):${problems.map((p) => `\n  - ${p}`).join("")}`);
    console.log(`expected conflicts (${expected.length}):${expected.map((x) => `\n  - ${x}`).join("")}`);
    console.log(`found conflicts (${found.length}):${found.map((x) => `\n  - ${x}`).join("")}`);
    console.log(`precedence: ${draft.precedence ? draft.precedence.doc : "none"} (expected ${card.precedence.stated_in || "none"})`);
    console.log(`deadlines: ${(draft.deadlines || []).map((d) => `${d.id}=${d.local} ${d.time_zone}`).join(", ")}`);
    if (!problems.length) {
      // With no choice made, each difference follows the stated precedence or stays open.
      const profiles = JSON.parse(readFileSync(join(root, "desk", "examples.json"), "utf8"));
      const drafted = draftToCard(draft, docs, {}, { slug });
      const rows = Object.entries(profiles).map(([pid, p]) => {
        const got = evaluateCall(drafted, p).verdict;
        const want = evaluateCall(card, p).verdict;
        return `${pid} ${got === want ? "ok" : `MISMATCH got ${got}, want ${want}`}`;
      });
      console.log(`verdicts: ${rows.join("; ")}`);
    }
  }
} else {
  console.error("Usage: node tools/eval-drafter.mjs prompts|score");
  process.exit(2);
}
