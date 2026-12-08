// The organizer tool's draft: what the model saves with website_save_draft, how the
// page checks it, and how it becomes a rulecard.json once the organizer has decided
// which document governs each difference. Runs in the browser and in Node.

import { zonedToISO } from "./time.js";
import { COUNTRY_CODES } from "./countries.js";

export const KINDS = ["hackathon", "grant", "challenge", "game_jam", "competition", "other"];
export const LEVELS = ["must", "should", "may"];
export const STUDENT_LEVELS = ["any", "high_school", "high_school_senior", "undergraduate", "graduate"];
export const FIELDS = ["eligibility", "deadlines", "submission", "other"];
export const SOURCE_FIELDS = ["age", "guardian", "countries", "students", "team_size", "new_projects", "excluded_groups"];
// The source entry that quotes each eligibility value.
const SOURCE_OF = { min_age: "age", max_age: "age", age_on: "age", age_of_majority: "age", guardian_consent_under: "guardian", countries: "countries", students: "students", team_size: "team_size", new_projects_only: "new_projects" };
export const AGE_ON = ["entry", "deadline"];

const str = (description, extra = {}) => ({ type: "string", description, ...extra });
const int = (description) => ({ type: "integer", minimum: 0, maximum: 200, description });
const quoteRef = (what) => ({
  doc: str("The id of the document the quote comes from, as website_get_documents gives it."),
  quote: str(`${what} Copy it word for word from that document: the page rejects any quote it cannot find.`, { minLength: 3 }),
});
const strings = (description) => ({ type: "array", items: { type: "string" }, description });

const countriesSchema = {
  type: "object",
  description: "Where entrants may live.",
  properties: {
    mode: { type: "string", enum: ["all", "all_except", "only"], description: "all: any country. all_except: every country but those listed. only: just those listed." },
    list: strings("ISO 3166-1 alpha-2 country codes, such as BR or US."),
    subregions_excluded: strings("ISO 3166-2 codes of regions that cannot enter, such as CA-QC."),
    subregions_only: strings("ISO 3166-2 codes when only some regions of a listed country can enter."),
    region_names: {
      type: "array",
      description: "A readable name for each region code used above.",
      items: { type: "object", properties: { code: str("ISO 3166-2 code."), name: str("Its name, such as Quebec.") }, required: ["code", "name"], additionalProperties: false },
    },
  },
  required: ["mode"],
  additionalProperties: false,
};

const eligibilityProperties = {
  min_age: int("Youngest age allowed. Omit when no document sets one."),
  age_of_majority: { type: "boolean", description: "True when entrants must have reached the legal age of majority where they live, a rule with no number (then omit min_age unless a document also gives one)." },
  max_age: int("Oldest age allowed. Omit when there is none."),
  guardian_consent_under: int("Entrants under this age need a parent or guardian's consent. Omit when not stated."),
  age_on: { type: "string", enum: AGE_ON, description: "When the age rules are measured: entry (when the entrant joins or enters) or deadline (on the closing date). Omit when no document says." },
  countries: countriesSchema,
  student_levels: { type: "array", items: { type: "string", enum: STUDENT_LEVELS }, description: "Only these students can enter; any means any student. Omit when entry is not limited to students." },
  team_min: int("Smallest team, usually 1."),
  team_max: int("Largest team. Omit when there is no limit."),
  new_projects_only: { type: "boolean", description: "True when projects must be started for this call." },
};

export const DRAFT_SCHEMA = {
  type: "object",
  properties: {
    call: {
      type: "object",
      properties: {
        title: str("The call's name."),
        organizer: str("Who runs it."),
        kind: { type: "string", enum: KINDS, description: "What kind of call it is." },
      },
      required: ["title", "organizer", "kind"],
      additionalProperties: false,
    },
    precedence: {
      type: "object",
      description: "Only when a document says which document wins if they differ. Omit otherwise.",
      properties: quoteRef("The sentence that says which document wins."),
      required: ["doc", "quote"],
      additionalProperties: false,
    },
    deadlines: {
      type: "array",
      description: "Each dated step, such as the submission deadline, as the governing document states it.",
      items: {
        type: "object",
        properties: {
          id: str("A short id, such as submission or submission_opens."),
          label: str("A short label, such as Submission deadline."),
          local: str("The date and time exactly as written, as YYYY-MM-DDTHH:MM. Do not convert time zones."),
          time_zone: str("The IANA time zone for that time, such as America/New_York for Eastern Time."),
          ...quoteRef("The sentence that gives this date."),
        },
        required: ["id", "label", "local", "time_zone", "doc", "quote"],
        additionalProperties: false,
      },
    },
    eligibility: {
      type: "object",
      description: "Who can enter, as the governing document states it.",
      properties: {
        ...eligibilityProperties,
        excluded_groups: strings("Groups that cannot enter, such as sponsor employees."),
        sources: {
          type: "array",
          description: "One quote for each eligibility rule you filled in.",
          items: {
            type: "object",
            properties: { field: { type: "string", enum: SOURCE_FIELDS }, ...quoteRef("The sentence that sets this rule.") },
            required: ["field", "doc", "quote"],
            additionalProperties: false,
          },
        },
      },
      required: ["countries", "sources"],
      additionalProperties: false,
    },
    submission: {
      type: "array",
      description: "Each thing an entry must, should or may include.",
      items: {
        type: "object",
        properties: {
          id: str("A short id, such as video or repository."),
          level: { type: "string", enum: LEVELS, description: "must, should or may, as the governing document words it." },
          label: str("A short label of a few words, such as Demo video under 3 minutes."),
          ...quoteRef("The sentence that asks for it."),
        },
        required: ["id", "level", "label", "doc", "quote"],
        additionalProperties: false,
      },
    },
    conflicts: {
      type: "array",
      description: "Every place where two documents say different things about the same rule. Leave it empty when they agree.",
      items: {
        type: "object",
        properties: {
          item: str("What differs, in a few words, such as submission deadline."),
          field: { type: "string", enum: FIELDS, description: "Which part of the rules it affects." },
          between: {
            type: "array",
            minItems: 2,
            description: "The differing sentences, one from each document.",
            items: { type: "object", properties: quoteRef("The sentence."), required: ["doc", "quote"], additionalProperties: false },
          },
          readings: {
            type: "array",
            description: "One reading per document in between, giving that document's value, so the page can follow whichever document the organizer chooses. For eligibility: the eligibility rules that document implies. For a deadline: deadline_id, local and time_zone. For a thing to submit: item_id and level.",
            items: {
              type: "object",
              properties: {
                doc: str("The document id."),
                ...eligibilityProperties,
                deadline_id: str("For a deadline difference: the id of the deadline in deadlines."),
                local: str("For a deadline difference: this document's date and time as YYYY-MM-DDTHH:MM."),
                time_zone: str("For a deadline difference: the IANA time zone for this document's time."),
                item_id: str("For a difference in what to submit: the id of the item in submission."),
                level: { type: "string", enum: LEVELS, description: "For a difference in what to submit: must, should or may, as this document words it." },
              },
              required: ["doc"],
              additionalProperties: false,
            },
          },
        },
        required: ["item", "field", "between"],
        additionalProperties: false,
      },
    },
  },
  required: ["call", "deadlines", "eligibility", "submission", "conflicts"],
  additionalProperties: false,
};

const norm = (t) => String(t).replace(/\s+/g, " ").trim();
const ISO2 = new Set(COUNTRY_CODES);

/**
 * Check a draft against the documents. Everything the model could get wrong in a way
 * code can see is reported, so the model can fix it and save again.
 *
 * :param draft: The draft object.
 * :param docs: [{id, title, text}].
 * :return: A list of problems in plain sentences, empty when the draft is fine.
 */
export function checkDraft(draft, docs) {
  const problems = [];
  const byId = new Map(docs.map((d) => [d.id, norm(d.text)]));
  const quoteOk = (ref, where) => {
    if (!byId.has(ref.doc)) problems.push(`${where}: there is no document with id "${ref.doc}". Use an id from website_get_documents.`);
    else if (!byId.get(ref.doc).includes(norm(ref.quote))) problems.push(`${where}: this quote is not in ${ref.doc} word for word: "${ref.quote}". Copy the exact sentence.`);
  };
  if (draft.precedence) quoteOk(draft.precedence, "precedence");
  for (const [i, d] of (draft.deadlines || []).entries()) {
    quoteOk(d, `deadlines[${i}] (${d.id})`);
    try { zonedToISO(d.local, d.time_zone); } catch (error) { problems.push(`deadlines[${i}] (${d.id}): ${error.message}.`); }
  }
  const e = draft.eligibility || {};
  for (const [i, s] of (e.sources || []).entries()) quoteOk(s, `eligibility.sources[${i}] (${s.field})`);
  const checkCountries = (c, where) => {
    if (!c) return;
    for (const code of c.list || []) if (!ISO2.has(code)) problems.push(`${where}.list: "${code}" is not an ISO 3166-1 alpha-2 code.`);
    for (const code of [...(c.subregions_excluded || []), ...(c.subregions_only || [])]) {
      if (!/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(code)) problems.push(`${where}: "${code}" is not an ISO 3166-2 code such as CA-QC.`);
    }
    if (c.mode === "only" && !(c.list || []).length) problems.push(`${where}: mode "only" needs at least one country in list.`);
  };
  checkCountries(e.countries, "eligibility.countries");
  if (e.min_age != null && e.max_age != null && e.min_age > e.max_age) problems.push("eligibility: min_age is larger than max_age.");
  if (e.team_min != null && e.team_max != null && e.team_min > e.team_max) problems.push("eligibility: team_min is larger than team_max.");
  for (const [i, s] of (draft.submission || []).entries()) quoteOk(s, `submission[${i}] (${s.id})`);
  for (const [i, c] of (draft.conflicts || []).entries()) {
    const where = `conflicts[${i}] (${c.item})`;
    (c.between || []).forEach((b, j) => quoteOk(b, `${where}.between[${j}]`));
    if (new Set((c.between || []).map((b) => b.doc)).size < 2) problems.push(`${where}: the quotes must come from at least two different documents.`);
    for (const r of c.readings || []) {
      if (!(c.between || []).some((b) => b.doc === r.doc)) problems.push(`${where}: a reading names "${r.doc}", which is not one of the documents in between.`);
      checkCountries(r.countries, `${where} reading ${r.doc} countries`);
      if (c.field === "deadlines") {
        if (!(draft.deadlines || []).some((d) => d.id === r.deadline_id)) problems.push(`${where} reading ${r.doc}: deadline_id must be the id of a deadline in deadlines.`);
        try { zonedToISO(r.local, r.time_zone); } catch (error) { problems.push(`${where} reading ${r.doc}: ${error.message}.`); }
      }
      if (c.field === "submission") {
        if (!(draft.submission || []).some((x) => x.id === r.item_id)) problems.push(`${where} reading ${r.doc}: item_id must be the id of an item in submission.`);
        if (!LEVELS.includes(r.level)) problems.push(`${where} reading ${r.doc}: level must be must, should or may.`);
      }
    }
    if (["eligibility", "deadlines", "submission"].includes(c.field)) {
      const missing = [...new Set((c.between || []).map((b) => b.doc))].filter((doc) => !(c.readings || []).some((r) => r.doc === doc));
      if (missing.length) problems.push(`${where}: add a reading for ${missing.join(", ")}, giving the value that document states, so the organizer's choice can be applied.`);
    }
  }
  const ids = (list) => list.map((x) => x.id);
  for (const [name, list] of [["deadlines", draft.deadlines || []], ["submission", draft.submission || []]]) {
    const seen = ids(list);
    if (new Set(seen).size !== seen.length) problems.push(`${name}: each id must be different.`);
  }
  return problems;
}

const slugOf = (text) => String(text).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) || "call";

// Flat draft eligibility fields → the card's nested eligibility values.
function eligibilityValues(flat) {
  const out = {};
  if ("min_age" in flat) out.min_age = flat.min_age;
  if ("age_of_majority" in flat) out.age_of_majority = !!flat.age_of_majority;
  if ("max_age" in flat) out.max_age = flat.max_age;
  if ("guardian_consent_under" in flat) out.guardian_consent_under = flat.guardian_consent_under;
  if ("age_on" in flat) out.age_on = flat.age_on;
  if (flat.countries) {
    out.countries = {
      mode: flat.countries.mode,
      list: flat.countries.list || [],
      subregions_excluded: flat.countries.subregions_excluded || [],
      subregions_only: flat.countries.subregions_only || [],
      region_names: Object.fromEntries((flat.countries.region_names || []).map((r) => [r.code, r.name])),
    };
  }
  if ("student_levels" in flat) out.students = flat.student_levels?.length ? { levels: flat.student_levels } : null;
  if ("team_min" in flat || "team_max" in flat) out.team_size = { min: flat.team_min ?? 1, max: flat.team_max ?? null };
  if ("new_projects_only" in flat) out.new_projects_only = !!flat.new_projects_only;
  return out;
}

/**
 * Turn a checked draft into a rulecard.json.
 *
 * :param draft: A draft that passed checkDraft.
 * :param docs: [{id, title, text}].
 * :param choices: {conflict index: document id that governs, or "open"}.
 * :param meta: {slug, official_page}.
 * :return: The card.
 */
export function draftToCard(draft, docs, choices = {}, meta = {}) {
  const docTitle = (id) => docs.find((d) => d.id === id)?.title || id;
  const e = draft.eligibility;
  const sources = {};
  for (const s of e.sources || []) if (!sources[s.field]) sources[s.field] = { doc: s.doc, quote: s.quote };
  const eligibility = {
    min_age: null, age_of_majority: false, max_age: null, guardian_consent_under: null,
    countries: { mode: "all", list: [], subregions_excluded: [], subregions_only: [], region_names: {} },
    students: null, team_size: { min: 1, max: null }, new_projects_only: false,
    ...eligibilityValues(e),
    excluded_groups: e.excluded_groups || [],
    sources,
  };
  const deadlines = (draft.deadlines || []).map((d) => ({ id: d.id, label: d.label, at: zonedToISO(d.local, d.time_zone), tz: d.time_zone, source: { doc: d.doc, quote: d.quote } }));
  const submission = (draft.submission || []).map((s) => ({ id: s.id, level: s.level, label: s.label, detail: s.label, sources: [{ doc: s.doc, quote: s.quote }] }));
  const quoteOf = (c, doc) => c.between.find((b) => b.doc === doc)?.quote;
  // An eligibility rule that one document sets and another leaves out means "no such
  // rule" in the second document, so each reading gets every rule the conflict touches.
  const NO_RULE = { min_age: null, age_of_majority: false, max_age: null, guardian_consent_under: null, age_on: null, countries: { mode: "all", list: [], subregions_excluded: [], subregions_only: [], region_names: {} }, students: null, team_size: { min: 1, max: null }, new_projects_only: false };
  const fullSet = (c, r) => {
    const sets = (c.readings || []).map(({ doc, ...flat }) => eligibilityValues(flat));
    const touched = new Set(sets.flatMap((x) => Object.keys(x)));
    const { doc, ...flat } = r;
    const own = eligibilityValues(flat);
    return Object.fromEntries([...touched].map((k) => [k, k in own ? own[k] : structuredClone(NO_RULE[k])]));
  };
  // A deadline or submission reading as the card stores it.
  const cardReading = (c, r) => {
    const quote = quoteOf(c, r.doc);
    if (c.field === "deadlines") return { doc: r.doc, quote, deadline: { id: r.deadline_id, at: zonedToISO(r.local, r.time_zone), tz: r.time_zone } };
    if (c.field === "submission") return { doc: r.doc, quote, item: { id: r.item_id, level: r.level } };
    return { doc: r.doc, quote, set: fullSet(c, r) };
  };
  const stated = draft.precedence?.doc || null;
  const conflicts = (draft.conflicts || []).map((c, i) => {
    const choice = choices[i] ?? (stated && c.between.some((b) => b.doc === stated) ? stated : "open");
    const base = { item: c.item, field: c.field, between: c.between };
    if (choice === "open") {
      const readings = (c.readings || []).map((r) => cardReading(c, r));
      return { ...base, ...(readings.length ? { readings } : {}), resolution: null, status: "open" };
    }
    const governing = c.between.find((b) => b.doc === choice);
    // The organizer's choice also decides the value on that point, with its quote.
    const reading = (c.readings || []).find((r) => r.doc === choice);
    if (reading && c.field === "eligibility") {
      const set = fullSet(c, reading);
      Object.assign(eligibility, set);
      for (const key of Object.keys(set)) if (SOURCE_OF[key]) sources[SOURCE_OF[key]] = { doc: choice, quote: governing.quote };
    }
    if (reading && c.field === "deadlines") {
      const d = deadlines.find((x) => x.id === reading.deadline_id);
      if (d) Object.assign(d, { at: zonedToISO(reading.local, reading.time_zone), tz: reading.time_zone, source: { doc: choice, quote: governing.quote } });
    }
    if (reading && c.field === "submission") {
      const item = submission.find((x) => x.id === reading.item_id);
      if (item) Object.assign(item, { level: reading.level, sources: [{ doc: choice, quote: governing.quote }] });
    }
    const why = stated === choice ? "as the documents state" : "the organizer's choice";
    return { ...base, resolution: `${docTitle(choice)} applies (${why}): "${governing?.quote}"`, status: "resolved" };
  });
  const slug = meta.slug ? slugOf(meta.slug) : slugOf(draft.call.title);
  return {
    schema: "rulecard/0",
    call: { slug, title: draft.call.title, organizer: draft.call.organizer, kind: draft.call.kind, official_page: meta.official_page || "./" },
    documents: docs.map((d) => ({ id: d.id, title: d.title, file: `docs/${d.id}.md`, rank: stated ? (d.id === stated ? 1 : 2) : null })),
    precedence: stated ? { stated_in: stated, quote: draft.precedence.quote, chosen_by_organizer: false } : { stated_in: null, quote: null, chosen_by_organizer: Object.values(choices).some((v) => v !== "open") },
    deadlines,
    eligibility,
    submission,
    judging: [],
    prizes: [],
    conflicts,
    updated_at: new Date().toISOString(),
  };
}
