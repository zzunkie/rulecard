// What an ideal model would save with website_save_draft for a hand-made card.
export function cardToDraft(card) {
  const flat = (e) => {
    const out = {};
    for (const k of ["min_age", "max_age", "guardian_consent_under", "age_on"]) if (e[k] != null) out[k] = e[k];
    if (e.countries) {
      const c = e.countries;
      out.countries = { mode: c.mode, list: c.list || [], subregions_excluded: c.subregions_excluded || [], subregions_only: c.subregions_only || [], region_names: Object.entries(c.region_names || {}).map(([code, name]) => ({ code, name })) };
    }
    if (e.students) out.student_levels = e.students.levels;
    if (e.team_size) { out.team_min = e.team_size.min ?? 1; if (e.team_size.max != null) out.team_max = e.team_size.max; }
    if ("new_projects_only" in e) out.new_projects_only = !!e.new_projects_only;
    return out;
  };
  const e = card.eligibility;
  return {
    call: { title: card.call.title, organizer: card.call.organizer, kind: card.call.kind },
    ...(card.precedence.stated_in ? { precedence: { doc: card.precedence.stated_in, quote: card.precedence.quote } } : {}),
    deadlines: card.deadlines.map((d) => ({ id: d.id, label: d.label, local: d.at.slice(0, 16), time_zone: d.tz, doc: d.source.doc, quote: d.source.quote })),
    eligibility: { ...flat(e), excluded_groups: e.excluded_groups, sources: Object.entries(e.sources).map(([field, s]) => ({ field: field === "age" ? "age" : field, doc: s.doc, quote: s.quote })) },
    submission: card.submission.map((s) => ({ id: s.id, level: s.level, label: s.label, doc: s.sources[0].doc, quote: s.sources[0].quote })),
    conflicts: card.conflicts.map((c) => ({
      item: c.item, field: c.field, between: c.between,
      ...(c.readings ? { readings: c.readings.map((r) => {
        if (r.deadline) return { doc: r.doc, deadline_id: r.deadline.id, local: r.deadline.at.slice(0, 16), time_zone: r.deadline.tz };
        if (r.item) return { doc: r.doc, item_id: r.item.id, level: r.item.level };
        return { doc: r.doc, ...flat({ ...r.set, countries: r.set.countries }) };
      }) } : {}),
    })),
  };
}

