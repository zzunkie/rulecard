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

test("the organizer's choice sets deadline, level and age, including a document with no age rule", async () => {
  const { cardToDraft } = await import("./ideal-draft.mjs");
  const { draftToCard, checkDraft } = await import("../lib/draft.js");
  const { readFileSync } = await import("node:fs");
  const card = JSON.parse(readFileSync(new URL("../calls/harborline/rulecard.json", import.meta.url), "utf8"));
  const docs = card.documents.map((d) => ({ id: d.id, title: d.title, text: readFileSync(new URL(`../calls/harborline/${d.file}`, import.meta.url), "utf8") }));
  const draft = cardToDraft(card);
  assert.deepEqual(checkDraft(draft, docs), []);
  const index = (item) => draft.conflicts.findIndex((c) => c.item === item);
  const chosen = draftToCard(draft, docs, { [index("submission deadline")]: "overview", [index("video narration")]: "overview", [index("minimum age")]: "overview" });
  assert.equal(chosen.deadlines.find((d) => d.id === "submission").at, "2027-02-01T23:45:00-05:00");
  assert.equal(chosen.submission.find((s) => s.id === "video_narration").level, "must");
  assert.equal(chosen.eligibility.min_age, null);
  const open = draftToCard(draft, docs, { [index("submission deadline")]: "open" });
  assert.equal(open.conflicts[index("submission deadline")].status, "open");
  assert.equal(open.conflicts[index("submission deadline")].readings.length, 2);
});
