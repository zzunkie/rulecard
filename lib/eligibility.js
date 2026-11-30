// Decide whether an applicant profile can enter a call, from a rulecard.json.
// Runs in the browser and in Node. The profile never leaves this function.
//
// Profile fields (all optional; a missing field makes the related check unknown):
//   country        ISO 3166-1 alpha-2, e.g. "KR"
//   subregion      ISO 3166-2 code, e.g. "CA-QC" (fictional calls may use made-up codes)
//   age            whole years at the deadline
//   student_level  "none" | "high_school" | "high_school_senior" | "undergraduate" | "graduate"
//   team_size      people on the team, including the applicant
//   project        "new" | "existing"

const VERDICT = { ok: "eligible", fail: "not_eligible", unknown: "needs_check" };

const countryNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryName = (code) => { try { return countryNames?.of(code) || code; } catch { return code; } };

function check(id, ok, text, source, condition) {
  return { id, ok, text, source: source || null, condition: condition || null };
}

// Readable names for the student levels a Rulecard can list.
const STUDENT_LEVEL_NAMES = { any: "any student", high_school: "high school students", high_school_senior: "high school seniors", undergraduate: "undergraduates", graduate: "graduate students" };

export function evaluateRules(rules, profile, sources = {}) {
  const p = profile || {};
  const checks = [];

  if (rules.min_age != null || rules.max_age != null) {
    const range = rules.max_age != null ? `${rules.min_age ?? 0} to ${rules.max_age}` : `${rules.min_age} or older`;
    if (p.age == null) checks.push(check("age", null, `Age must be ${range}; add your age.`, sources.age));
    else if (rules.min_age != null && p.age < rules.min_age) checks.push(check("age", false, `You must be at least ${rules.min_age}.`, sources.age));
    else if (rules.max_age != null && p.age > rules.max_age) checks.push(check("age", false, `You must be ${rules.max_age} or younger.`, sources.age));
    else checks.push(check("age", true, `Age ${range}.`, sources.age));
  }

  if (rules.guardian_consent_under != null) {
    if (p.age == null) checks.push(check("guardian", null, `Entrants under ${rules.guardian_consent_under} need a parent or guardian's consent; add your age.`, sources.guardian));
    else if (p.age < rules.guardian_consent_under) checks.push(check("guardian", true, `Under ${rules.guardian_consent_under}: a parent or guardian's consent is needed.`, sources.guardian, "parent or guardian consent"));
  }

  const c = rules.countries;
  if (c && c.mode !== "all") {
    const region = p.subregion || null;
    const regionName = (code) => c.region_names?.[code] || code;
    const listNames = (codes) => codes.map(regionName).join(", ");
    if (!p.country) checks.push(check("countries", null, "Where you live decides this; add your country.", sources.countries));
    else if (c.mode === "all_except" && c.list.includes(p.country)) checks.push(check("countries", false, `Residents of ${countryName(p.country)} cannot enter.`, sources.countries));
    else if (c.mode === "only" && !c.list.includes(p.country)) checks.push(check("countries", false, `Only residents of ${c.subregions_only?.length ? listNames(c.subregions_only) : c.list.map(countryName).join(", ")} can enter.`, sources.countries));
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
      checks.push(check("students", true, cond ? `Allowed if ${cond}.` : "Your student status is allowed.", sources.students, cond));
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

  const verdict = checks.some((x) => x.ok === false) ? VERDICT.fail : checks.some((x) => x.ok === null) ? VERDICT.unknown : VERDICT.ok;
  return {
    verdict,
    checks,
    conditions: checks.filter((x) => x.ok === true && x.condition).map((x) => x.condition),
    notes: (rules.excluded_groups || []).map((g) => `Not open to: ${g}`),
  };
}

// Open conflicts on eligibility are evaluated once per reading. If the readings
// disagree on the verdict, the answer is needs_check with every reading shown.
export function evaluateCall(card, profile) {
  const base = card.eligibility;
  const sources = base.sources || {};
  const open = (card.conflicts || []).filter((c) => c.status === "open" && c.field === "eligibility" && c.readings?.length);
  const resolved = (card.conflicts || []).filter((c) => c.status === "resolved" && c.field === "eligibility");
  const resolvedNotes = resolved.map((c) => ({ item: c.item, resolution: c.resolution, between: c.between }));

  if (!open.length) return { ...evaluateRules(base, profile, sources), readings: [], resolved_conflicts: resolvedNotes };

  let combos = [[]];
  for (const c of open) combos = combos.flatMap((prev) => c.readings.map((r) => [...prev, { conflict: c.item, doc: r.doc, quote: r.quote, set: r.set }]));

  const readings = combos.map((combo) => {
    const rules = Object.assign({}, base, ...combo.map((x) => x.set));
    const src = { ...sources };
    for (const x of combo) for (const key of Object.keys(x.set)) src[key === "min_age" || key === "max_age" ? "age" : key] = { doc: x.doc, quote: x.quote };
    return { from: combo.map(({ conflict, doc, quote }) => ({ conflict, doc, quote })), ...evaluateRules(rules, profile, src) };
  });

  const verdicts = [...new Set(readings.map((r) => r.verdict))];
  if (verdicts.length === 1) {
    const first = readings[0];
    return { verdict: first.verdict, checks: first.checks, conditions: [...new Set(readings.flatMap((r) => r.conditions))], notes: first.notes, readings, resolved_conflicts: resolvedNotes };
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
