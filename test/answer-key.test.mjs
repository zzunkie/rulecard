// The answer key for the fictional calls (design/fictional-calls.md) and the real calls' unofficial
// Rulecards, plus deadline conversion.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluateCall } from "../lib/eligibility.js";
import { describeDeadline, offsetMatchesZone } from "../lib/time.js";

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const profiles = load("../desk/examples.json");
// Example applicants give a birth date, so ages are computed for a fixed day of entry.
const CTX = { today: "2026-12-01T00:00:00Z" };
const cards = Object.fromEntries(["harborline", "northfield", "riverton", "lantern", "agenticweb", "hackout", "teensinai"].map((s) => [s, load(`../calls/${s}/rulecard.json`)]));

const E = "eligible", N = "not_eligible", Q = "needs_check";
const key = {
  // The Open Agentic Web Challenge asks for "the age of majority where they reside", which
  // its documents never put as a number. lib/majority.js gives 18 for Colorado, so the
  // 17-year-old cannot enter; Nigeria is not listed, so the 20-year-old needs a check.
  // HackOut! takes high school students aged 13 to 18 in teams of 2 to 4. Teens in AI's
  // overview says "Ages 13+ only" and its rules say under 18, so the 20-year-old needs a check.
  P1: { harborline: E, northfield: N, riverton: N, lantern: E, agenticweb: E, hackout: N, teensinai: N },
  P2: { harborline: N, northfield: Q, riverton: E, lantern: E, agenticweb: N, hackout: E, teensinai: E },
  P3: { harborline: N, northfield: E, riverton: N, lantern: E, agenticweb: N, hackout: N, teensinai: N },
  P4: { harborline: E, northfield: E, riverton: N, lantern: E, agenticweb: Q, hackout: N, teensinai: Q },
};

for (const [pid, row] of Object.entries(key)) {
  for (const [slug, want] of Object.entries(row)) {
    test(`${pid} × ${slug} → ${want}`, () => {
      assert.equal(evaluateCall(cards[slug], profiles[pid], CTX).verdict, want);
    });
  }
}

const failed = (r) => r.checks.filter((c) => c.ok === false).map((c) => c.id).sort();

test("reasons match the answer key", () => {
  assert.deepEqual(failed(evaluateCall(cards.harborline, profiles.P2, CTX)), ["age"]);
  assert.deepEqual(failed(evaluateCall(cards.harborline, profiles.P3, CTX)), ["countries", "team_size"]);
  assert.deepEqual(failed(evaluateCall(cards.riverton, profiles.P3, CTX)), ["countries", "new_projects"]);
  assert.deepEqual(failed(evaluateCall(cards.riverton, profiles.P1, CTX)), ["countries"]);
  assert.deepEqual(failed(evaluateCall(cards.northfield, profiles.P1, CTX)), ["age", "students"]);
  assert.deepEqual(evaluateCall(cards.riverton, profiles.P2, CTX).conditions, ["parent or guardian consent"]);
  assert.deepEqual(evaluateCall(cards.lantern, profiles.P2, CTX).conditions, ["parent or guardian consent"]);
});

test("Northfield P2 shows all three documents", () => {
  const r = evaluateCall(cards.northfield, profiles.P2, CTX);
  assert.deepEqual(r.readings.map((x) => [x.from[0].doc, x.verdict]), [["guide", E], ["regulations", N], ["faq", E]]);
});

test("missing profile fields give needs_check, not a guess", () => {
  assert.equal(evaluateCall(cards.harborline, { country: "CA", age: 30, team_size: 1 }).verdict, Q);
  assert.equal(evaluateCall(cards.harborline, { country: "CA", subregion: "CA-QC", age: 30, team_size: 1 }).verdict, N);
  assert.equal(evaluateCall(cards.riverton, { country: "US", subregion: "US-CO", age: 30, team_size: 1 }).verdict, Q);
});

test("deadlines convert to Seoul time", () => {
  const seoul = (slug) => describeDeadline(cards[slug].deadlines.find((d) => d.id === "submission"), "Asia/Seoul").local;
  assert.equal(seoul("harborline"), "2027-02-02 07:00 (Asia/Seoul)");
  assert.equal(seoul("northfield"), "2027-01-21 14:59 (Asia/Seoul)");
  assert.equal(seoul("riverton"), "2027-03-16 04:00 (Asia/Seoul)");
  assert.equal(seoul("lantern"), "2027-01-31 05:00 (Asia/Seoul)");
  assert.equal(seoul("agenticweb"), "2027-01-12 01:00 (Asia/Seoul)");
  assert.equal(seoul("hackout"), "2027-02-01 13:59 (Asia/Seoul)");
  assert.equal(seoul("teensinai"), "2027-02-16 03:45 (Asia/Seoul)");
});

test("every deadline offset matches its time zone", () => {
  for (const card of Object.values(cards)) for (const d of card.deadlines) assert.ok(offsetMatchesZone(d.at, d.tz), `${card.call.slug} ${d.id}`);
  assert.equal(offsetMatchesZone("2027-03-15T12:00:00-08:00", "America/Los_Angeles"), false);
});

test("organizer times get the right offset", async () => {
  const { zonedToISO } = await import("../lib/time.js");
  assert.equal(zonedToISO("2027-02-01T17:00", "America/New_York"), "2027-02-01T17:00:00-05:00");
  assert.equal(zonedToISO("2027-03-15T12:00", "America/Los_Angeles"), "2027-03-15T12:00:00-07:00");
  assert.equal(zonedToISO("2027-01-30T21:00", "Europe/Berlin"), "2027-01-30T21:00:00+01:00");
  assert.equal(zonedToISO("2027-01-12T01:00", "Asia/Kolkata"), "2027-01-12T01:00:00+05:30");
  assert.throws(() => zonedToISO("2027-03-14T02:30", "America/New_York"));
  assert.throws(() => zonedToISO("2027-02-01T17:00", "Mars/Olympus"));
});

test("age measured at entry: turning 18 before the deadline means entering from the birthday", () => {
  const r = evaluateCall(cards.harborline, { country: "KR", birth_date: "2008-12-20", team_size: 1 }, CTX);
  assert.equal(r.verdict, E);
  assert.ok(r.conditions.includes("Enter on or after 20 December 2026."));
});

test("age measured at entry: turning 18 after the deadline is too late", () => {
  const r = evaluateCall(cards.harborline, { country: "KR", birth_date: "2009-03-01", team_size: 1 }, CTX);
  assert.equal(r.verdict, N);
});

test("excluded groups: a person linked to the organizer must check", () => {
  assert.equal(evaluateCall(cards.harborline, { ...profiles.P1, affiliated: "yes" }, CTX).verdict, Q);
  assert.equal(evaluateCall(cards.harborline, { ...profiles.P1, affiliated: "no" }, CTX).verdict, E);
});

test("age of majority comes from the reference list where the country is listed", () => {
  const at = (profile) => evaluateCall(cards.agenticweb, { ...profiles.P6, ...profile }, CTX).verdict;
  assert.equal(at({}), E); // 18 in Germany
  assert.equal(at({ country: "KR", subregion: undefined }), N); // 19 in South Korea
  assert.equal(at({ country: "US", subregion: undefined }), Q); // 19 in Alabama and Nebraska, 21 in Mississippi
  assert.equal(at({ country: "US", subregion: "US-CO" }), E);
  assert.equal(at({ country: "NG", subregion: undefined }), Q); // not listed
});

// Judging opens on 12 January 2027 at 03:00 in Seoul. By then the challenge has closed and
// HackOut! 2027 has closed to new registrations, so neither may show "Yes".
const JUDGING = { today: "2027-01-12T03:00:00+09:00" };
const onJudgingDay = (slug) => evaluateCall(cards[slug], profiles.P6, JUDGING);

test("judging day: a closed call and a call closed to new registrations are not eligible", () => {
  assert.equal(onJudgingDay("agenticweb").verdict, N);
  assert.equal(onJudgingDay("agenticweb").entry.state, "closed");
  assert.equal(onJudgingDay("hackout").verdict, N);
  assert.equal(onJudgingDay("hackout").entry.state, "registration_closed");
  assert.deepEqual(failed(onJudgingDay("hackout")), ["entry_window"]);
  assert.equal(onJudgingDay("teensinai").verdict, Q);
  assert.equal(onJudgingDay("harborline").verdict, E);
});

test("before HackOut! registration closes: yes, with the enrollment condition and the registration deadline", () => {
  const r = evaluateCall(cards.hackout, profiles.P6, { today: "2026-12-13T12:00:00+09:00" });
  assert.equal(r.verdict, E);
  assert.equal(r.conditions[0], "If you stay enrolled in high school through January 31, 2027.");
  assert.match(r.conditions[1], /^Register before January 1, 2027/);
});

test("a preview of who the rules admit leaves the dates out", () => {
  assert.equal(evaluateCall(cards.agenticweb, profiles.P6, { ...JUDGING, window: false }).verdict, E);
});

test("documents that disagree on the deadline, with one reading passed: needs check", () => {
  const card = structuredClone(cards.harborline);
  for (const c of card.conflicts) if (c.field === "deadlines") c.status = "open";
  const r = evaluateCall(card, profiles.P1, { today: "2027-02-01T18:00:00-05:00" });
  assert.equal(r.entry.state, "unsettled");
  assert.equal(r.verdict, Q);
});
