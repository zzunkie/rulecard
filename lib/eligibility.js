// Decide whether an applicant profile can enter a call, from a rulecard.json.
// Runs in the browser and in Node. The profile never leaves this function.
//
// Profile fields (all optional; a missing field makes the related check unknown):
//   country        ISO 3166-1 alpha-2, e.g. "KR"
//   subregion      ISO 3166-2 code, e.g. "CA-QC" (fictional calls may use made-up codes)
//   birth_date     YYYY-MM-DD; ages are computed at the time the card's age_on names
//   age            whole years, used when birth_date is missing
//   affiliated     "yes" | "no": works for, or lives with someone who works for, the
//                  organizer or a sponsor
//   student_level  "none" | "high_school" | "high_school_senior" | "undergraduate" | "graduate"
//   team_size      people on the team, including the applicant
//   project        "new" | "existing"

import { majorityAge, MAJORITY_SOURCE } from "./majority.js";

const VERDICT = { ok: "eligible", fail: "not_eligible", unknown: "needs_check" };

const countryNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryName = (code) => { try { return countryNames?.of(code) || code; } catch { return code; } };
// Country names that read with "the" in a sentence ("in the United States").
const WITH_THE = new Set(["US", "GB", "NL", "PH", "CZ", "DO", "AE", "BS", "GM", "CF", "KM", "MV", "MH", "SB", "VA", "CD", "CG"]);
const placeName = (code) => (WITH_THE.has(code) ? `the ${countryName(code)}` : countryName(code));

function check(id, ok, text, source, condition, basis) {
  return { id, ok, text, source: source || null, condition: condition || null, basis: basis || null };
}

// Readable names for the student levels a Rulecard can list.
const STUDENT_LEVEL_NAMES = { any: "any student", high_school: "high school students", high_school_senior: "high school seniors", undergraduate: "undergraduates", graduate: "graduate students" };

const DAY = 86400000;
const dateOnly = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const formatDay = (d) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);

// Whole years between a birth date (YYYY-MM-DD) and a moment.
function ageOn(birthDate, at) {
  const [y, m, d] = birthDate.split("-").map(Number);
  const when = new Date(at);
  let age = when.getUTCFullYear() - y;
  if (when.getUTCMonth() + 1 < m || (when.getUTCMonth() + 1 === m && when.getUTCDate() < d)) age -= 1;
  return age;
}

// The day someone born on birthDate turns `years`.
function birthday(birthDate, years) {
  const [y, m, d] = birthDate.split("-").map(Number);
  return new Date(Date.UTC(y + years, m - 1, d));
}

/**
 * :param ctx: {today, deadline}. today is the moment of entry (default now) and deadline
 *   the call's closing moment (ISO 8601), used when a card measures age on the deadline.
 */
export function evaluateRules(rules, profile, sources = {}, ctx = {}) {
  const p = profile || {};
  const checks = [];
  const today = ctx.today ? new Date(ctx.today) : new Date();
  const deadline = ctx.deadline ? new Date(ctx.deadline) : null;
  const onDeadline = rules.age_on === "deadline" || (rules.age_on == null && deadline);
  const refDate = rules.age_on === "entry" || !deadline ? today : deadline;
  const when = rules.age_on === "entry" ? " when you enter" : rules.age_on === "deadline" ? " on the closing date" : "";
  const hasBirth = typeof p.birth_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.birth_date);
  const age = hasBirth ? ageOn(p.birth_date, refDate) : p.age;

  if (rules.min_age != null || rules.max_age != null) {
    const range = rules.max_age != null ? `${rules.min_age ?? 0} to ${rules.max_age}` : `${rules.min_age} or older`;
    if (age == null) checks.push(check("age", null, `Age must be ${range}${when}; add your date of birth.`, sources.age));
    else if (rules.min_age != null && age < rules.min_age) {
      // Measured at entry: someone who turns the minimum age before the deadline can
      // enter from that birthday.
      const turns = hasBirth ? birthday(p.birth_date, rules.min_age) : null;
      if (turns && !onDeadline && deadline && turns.getTime() <= dateOnly(deadline).getTime() && turns.getTime() > today.getTime() - DAY) {
        checks.push(check("age", true, `You turn ${rules.min_age} on ${formatDay(turns)}, before the deadline; enter on or after that day.`, sources.age, `Enter on or after ${formatDay(turns)}.`));
      } else checks.push(check("age", false, `You must be at least ${rules.min_age}${when}.`, sources.age));
    }
    else if (rules.max_age != null && age > rules.max_age) checks.push(check("age", false, `You must be ${rules.max_age} or younger${when}.`, sources.age));
    else checks.push(check("age", true, `Age ${range}${when}.`, sources.age));
  }

  // "At least the age of majority where they reside": the documents give no number, so the
  // age comes from lib/majority.js where the country is listed there. Elsewhere only 21 or
  // older settles it (18 in most countries, up to 21).
  if (rules.age_of_majority) {
    const rule = `You must have reached the age of majority where you live${when}`;
    const m = p.country ? majorityAge(p.country, p.subregion) : null;
    const place = m?.region || (p.country ? placeName(p.country) : "");
    const ref = `(${MAJORITY_SOURCE}; the call's documents give no number)`;
    if (age == null) checks.push(check("age", null, `${rule}; add your date of birth.`, sources.age));
    else if (m?.age != null) checks.push(check("age", age >= m.age, `${rule}. In ${place} that is ${m.age} ${ref}.`, sources.age, null, `Age of majority in ${place}: ${m.age}.`));
    else if (m && (age >= m.high || age < m.low)) checks.push(check("age", age >= m.high, `${rule}. In ${place} that is ${m.countryAge}, or ${m.exceptions} ${ref}.`, sources.age, null, `Age of majority in ${place}: ${m.countryAge}, or ${m.exceptions}.`));
    else if (m) checks.push(check("age", null, `${rule}. In ${place} that is ${m.countryAge}, but ${m.exceptions} ${ref}; check the age for your region.`, sources.age));
    else if (age >= 21) checks.push(check("age", true, `${rule}.`, sources.age));
    else checks.push(check("age", null, `${rule}. The call's documents do not say what that age is in your country; check it there.`, sources.age));
  }

  if (rules.guardian_consent_under != null) {
    if (age == null) checks.push(check("guardian", null, `Entrants under ${rules.guardian_consent_under} need a parent or guardian's consent; add your date of birth.`, sources.guardian));
    else if (age < rules.guardian_consent_under) checks.push(check("guardian", true, `Under ${rules.guardian_consent_under}: a parent or guardian's consent is needed.`, sources.guardian, "parent or guardian consent"));
  }

  const c = rules.countries;
  if (c && c.mode !== "all") {
    const region = p.subregion || null;
    const regionName = (code) => c.region_names?.[code] || code;
    const or = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0]);
    const listNames = (codes) => or(codes.map(regionName));
    if (!p.country) checks.push(check("countries", null, "Where you live decides this; add your country.", sources.countries));
    else if (c.mode === "all_except" && c.list.includes(p.country)) checks.push(check("countries", false, `Residents of ${countryName(p.country)} cannot enter.`, sources.countries));
    else if (c.mode === "only" && !c.list.includes(p.country)) checks.push(check("countries", false, `Only residents of ${c.subregions_only?.length ? listNames(c.subregions_only) : or(c.list.map(countryName))} can enter.`, sources.countries));
    else {
      const excluded = (c.subregions_excluded || []).filter((s) => s.startsWith(`${p.country}-`));
      const only = (c.subregions_only || []).filter((s) => s.startsWith(`${p.country}-`));
      if ((excluded.length || only.length) && !region) checks.push(check("countries", null, `It depends on where in ${countryName(p.country)} you live; add your region.`, sources.countries));
      else if (excluded.includes(region)) checks.push(check("countries", false, `Residents of ${regionName(region)} cannot enter.`, sources.countries));
      else if (only.length && !only.includes(region)) checks.push(check("countries", false, `Only residents of ${listNames(only)} can enter.`, sources.countries));
      else checks.push(check("countries", true, "Where you live is allowed.", sources.countries));
    }
  }

  if (rules.students) {
    const levels = rules.students.levels || ["any"];
    const named = levels.map((l) => STUDENT_LEVEL_NAMES[l] || l).join(", ");
    const lv = p.student_level;
    if (lv == null) checks.push(check("students", null, `Only students can apply (${named}); add your student status.`, sources.students));
    else if (lv === "none") checks.push(check("students", false, "Only students can apply.", sources.students));
    else if (!levels.includes("any") && !levels.includes(lv)) checks.push(check("students", false, `Only these students can apply: ${named}.`, sources.students));
    else {
      const cond = rules.students.conditions?.[lv];
      checks.push(check("students", true, cond ? `Allowed if ${cond}.` : "Your student status is allowed.", sources.students, cond ? `If ${cond}.` : null));
    }
  }

  const t = rules.team_size;
  if (t && (t.min > 1 || t.max != null)) {
    if (p.team_size == null) checks.push(check("team_size", null, "Add your team size.", sources.team_size));
    else if (t.max != null && p.team_size > t.max) checks.push(check("team_size", false, `Teams can have at most ${t.max} people.`, sources.team_size));
    else if (p.team_size < (t.min ?? 1)) checks.push(check("team_size", false, `Teams need at least ${t.min} people.`, sources.team_size));
    else checks.push(check("team_size", true, "Team size is allowed.", sources.team_size));
  }

  if (rules.new_projects_only) {
    if (p.project == null) checks.push(check("new_projects", null, "Only new projects are accepted; say whether yours is new.", sources.new_projects));
    else if (p.project === "existing") checks.push(check("new_projects", false, "Only projects started for this call are accepted.", sources.new_projects));
    else checks.push(check("new_projects", true, "New project.", sources.new_projects));
  }

  const groups = rules.excluded_groups || [];
  if (groups.length) {
    const list = groups.join("; ");
    if (p.affiliated === "yes") checks.push(check("excluded_groups", null, `Not open to: ${list}. Check whether this includes you.`, sources.excluded_groups));
    else if (p.affiliated === "no") checks.push(check("excluded_groups", true, "You are not in a group that cannot enter.", sources.excluded_groups));
    else checks.push(check("excluded_groups", true, `Not open to: ${list}.`, sources.excluded_groups, `Not open to: ${list}.`));
  }

  const verdict = checks.some((x) => x.ok === false) ? VERDICT.fail : checks.some((x) => x.ok === null) ? VERDICT.unknown : VERDICT.ok;
  return {
    verdict,
    checks,
    conditions: checks.filter((x) => x.ok === true && x.condition).map((x) => x.condition),
    // Facts from outside the call's documents that a passed check relied on.
    basis: checks.filter((x) => x.ok === true && x.basis).map((x) => x.basis),
    notes: [],
  };
}

const formatMoment = (at, tz) => new Intl.DateTimeFormat("en-US", { timeZone: tz || "UTC", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at));

/**
 * Where a call stands at a moment, from its deadlines: "open", "registration_closed" (only
 * teams that registered in time can still submit), "closed", or "unsettled" (the documents
 * give different submission deadlines, nothing decides between them and only some have
 * passed). text explains it in the organizer's time zone.
 */
export function entryStatus(card, now = new Date()) {
  const list = card.deadlines || [];
  const t = new Date(now).getTime();
  const passed = (d) => new Date(d.at).getTime() <= t;
  const submission = list.find((d) => d.id === "submission") || list[list.length - 1] || null;
  const registration = list.find((d) => d.id === "registration_closes");
  const readings = (card.conflicts || []).filter((c) => c.status === "open" && c.field === "deadlines")
    .flatMap((c) => (c.readings || []).map((r) => r.deadline)).filter((d) => d?.at && submission && d.id === submission.id);
  if (readings.length && readings.some(passed) && !readings.every(passed)) {
    return { state: "unsettled", deadline: submission, text: `The documents give different deadlines (${readings.map((d) => formatMoment(d.at, d.tz || submission.tz)).join("; ")}), at least one has passed, and none says which governs.` };
  }
  if (submission && (readings.length ? readings.every(passed) : passed(submission))) {
    return { state: "closed", deadline: submission, text: `Entries closed on ${formatMoment(submission.at, submission.tz)}.` };
  }
  if (registration && passed(registration)) {
    return { state: "registration_closed", deadline: registration, text: `New registrations closed on ${formatMoment(registration.at, registration.tz)}; only teams registered by then can submit${submission ? `, until ${formatMoment(submission.at, submission.tz)}` : ""}.` };
  }
  if (registration) return { state: "open", deadline: registration, text: `Register before ${formatMoment(registration.at, registration.tz)}.` };
  return { state: "open", deadline: submission, text: null };
}

/**
 * Who can enter a call now: the eligibility rules, then where the call stands on ctx.today
 * (default now). A closed call, or one closed to new registrations, is not_eligible.
 * ctx.window === false leaves the dates out, for previews of who a call's rules admit.
 */
export function evaluateCall(card, profile, ctx = {}) {
  const result = evaluateEligibility(card, profile, ctx);
  if (ctx.window === false) return result;
  const entry = entryStatus(card, ctx.today ? new Date(ctx.today) : new Date());
  if (entry.state === "closed" || entry.state === "registration_closed") {
    return { ...result, verdict: VERDICT.fail, checks: [check("entry_window", false, entry.text), ...result.checks], entry };
  }
  if (entry.state === "unsettled") {
    return { ...result, verdict: result.verdict === VERDICT.fail ? result.verdict : VERDICT.unknown, checks: [check("entry_window", null, `${entry.text} Ask the organizer.`), ...result.checks], entry };
  }
  if (entry.text) {
    return { ...result, checks: [...result.checks, check("entry_window", true, entry.text, null, entry.text)], conditions: [...result.conditions, entry.text], entry };
  }
  return { ...result, entry };
}

// Open conflicts on eligibility are evaluated once per reading. If the readings
// disagree on the verdict, the answer is needs_check with every reading shown.
function evaluateEligibility(card, profile, ctx = {}) {
  const base = card.eligibility;
  // Ages measured on the deadline use the call's last deadline.
  const last = (card.deadlines || []).map((d) => d.at).filter(Boolean).sort((a, b) => new Date(a) - new Date(b)).pop() || null;
  const context = { today: ctx.today, deadline: ctx.deadline ?? last };
  const sources = base.sources || {};
  const open = (card.conflicts || []).filter((c) => c.status === "open" && c.field === "eligibility" && c.readings?.length);
  const resolved = (card.conflicts || []).filter((c) => c.status === "resolved" && c.field === "eligibility");
  const resolvedNotes = resolved.map((c) => ({ item: c.item, resolution: c.resolution, between: c.between }));

  if (!open.length) return { ...evaluateRules(base, profile, sources, context), readings: [], resolved_conflicts: resolvedNotes };

  let combos = [[]];
  for (const c of open) combos = combos.flatMap((prev) => c.readings.map((r) => [...prev, { conflict: c.item, doc: r.doc, quote: r.quote, set: r.set }]));

  const readings = combos.map((combo) => {
    const rules = Object.assign({}, base, ...combo.map((x) => x.set));
    const src = { ...sources };
    for (const x of combo) for (const key of Object.keys(x.set)) src[key === "min_age" || key === "max_age" ? "age" : key] = { doc: x.doc, quote: x.quote };
    return { from: combo.map(({ conflict, doc, quote }) => ({ conflict, doc, quote })), ...evaluateRules(rules, profile, src, context) };
  });

  const verdicts = [...new Set(readings.map((r) => r.verdict))];
  if (verdicts.length === 1) {
    const first = readings[0];
    return { verdict: first.verdict, checks: first.checks, conditions: [...new Set(readings.flatMap((r) => r.conditions))], basis: [...new Set(readings.flatMap((r) => r.basis))], notes: first.notes, readings, resolved_conflicts: resolvedNotes };
  }
  return {
    verdict: VERDICT.unknown,
    checks: [check("documents_disagree", null, `The documents disagree on ${open.map((c) => c.item).join(" and ")}, and none says which governs. Ask the organizer.`, null)],
    conditions: [],
    notes: readings[0].notes,
    readings,
    resolved_conflicts: resolvedNotes,
  };
}
