// A draft that says what the hand-made cards say must give the same answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkDraft, draftToCard, DRAFT_SCHEMA } from "../lib/draft.js";
import { checkCard } from "../lib/rulecard-build.js";
import { evaluateCall } from "../lib/eligibility.js";
import { checkSchema, validateData } from "../runtime/actions.js";
import { cardToDraft } from "./ideal-draft.mjs";

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const profiles = load("../desk/examples.json");
const slugs = ["harborline", "northfield", "riverton", "lantern"];

function docsOf(slug, card) {
  return card.documents.map((d) => ({ id: d.id, title: d.title, text: readFileSync(new URL(`../calls/${slug}/${d.file}`, import.meta.url), "utf8") }));
}

test("the draft schema is one the runtime accepts, and drafts fit it", () => {
  checkSchema(DRAFT_SCHEMA);
  for (const slug of slugs) validateData(DRAFT_SCHEMA, cardToDraft(load(`../calls/${slug}/rulecard.json`)));
});

for (const slug of slugs) {
  test(`${slug}: draft → card gives the same verdicts`, () => {
    const original = load(`../calls/${slug}/rulecard.json`);
    const docs = docsOf(slug, original);
    const draft = cardToDraft(original);
    assert.deepEqual(checkDraft(draft, docs), []);
    const card = draftToCard(draft, docs, {}, { slug });
    assert.deepEqual(checkCard(card, Object.fromEntries(docs.map((d) => [d.id, d.text]))), []);
    for (const [pid, profile] of Object.entries(profiles)) {
      assert.equal(evaluateCall(card, profile).verdict, evaluateCall(original, profile).verdict, `${pid}`);
    }
  });
}

test("checkDraft names quotes the model paraphrased, bad zones and bad codes", () => {
  const original = load("../calls/harborline/rulecard.json");
  const docs = docsOf("harborline", original);
  const draft = cardToDraft(original);
  draft.deadlines[1].quote = "ends on Feb 1 at 5 PM ET";
  draft.deadlines[0].time_zone = "Eastern Time";
  draft.eligibility.countries.list.push("BRA");
  const problems = checkDraft(draft, docs);
  assert.equal(problems.length, 3, problems.join("\n"));
});

test("an organizer's choice on an open eligibility difference sets the rules", () => {
  const original = load("../calls/northfield/rulecard.json");
  const docs = docsOf("northfield", original);
  const card = draftToCard(cardToDraft(original), docs, { 0: "regulations" }, { slug: "northfield" });
  assert.equal(card.conflicts[0].status, "resolved");
  assert.equal(evaluateCall(card, profiles.P2).verdict, "not_eligible");
  assert.equal(evaluateCall(card, profiles.P3).verdict, "eligible");
});
