// Rulecard Builder page: the organizer pastes the call's documents, the assistant saves
// a draft through website_save_draft, the organizer decides each difference, and the
// page builds the Rulecard files. site-actions.js imports Builder from this file.

import { checkDraft, draftToCard } from "./lib/draft.js";
import { buildBundle, checkCard } from "./lib/rulecard-build.js";
import { callPage } from "./lib/call-page.js";
import { evaluateCall } from "./lib/eligibility.js";
import { makeZip } from "./lib/zip.js";

// The runtime's sandbox worker runs coded tools, so it gets no network and no scripts
// but its own, as on the project's call sites.
const SANDBOX_CSP = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

const DOCS_KEY = "rulecard-builder-docs-v1";
const VERDICT_WORDS = { eligible: "Yes", not_eligible: "No", needs_check: "Needs check" };
const LEVEL_WORDS = { must: "Required", should: "Recommended", may: "Optional" };
const STUDENT_WORDS = { any: "any student", high_school: "high school students", high_school_senior: "high school seniors", undergraduate: "undergraduates", graduate: "graduate students" };

const store = {
  get(key, fallback) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* keep working without saving */ } },
};

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const child of children.flat()) if (child != null) node.append(child);
  return node;
};

const slugOf = (text) => String(text).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
const countryName = (() => {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  return (code) => { try { return names.of(code); } catch { return code; } };
})();

const FIRST_EXAMPLE = "agenticweb";

export const Builder = {
  docs: [], // [{id, title, text}] as edited on the page
  examples: {},
  applicants: {},
  draft: null,
  draftDocs: null, // the documents the draft was checked against
  choices: {},

  async start() {
    const stored = store.get(DOCS_KEY, null);
    Builder.docs = stored || [{ id: "", title: "Official Rules", text: "" }];
    const load = async (file) => { try { return await (await fetch(new URL(file, import.meta.url))).json(); } catch { return {}; } };
    Builder.examples = await load("examples.json");
    Builder.applicants = await load("applicants.json");
    Builder.renderExamples();
    Builder.renderDocs();
    document.querySelector("#add-doc").addEventListener("click", () => {
      Builder.docs.push({ id: "", title: "", text: "" });
      Builder.saveDocs();
      Builder.renderDocs();
      document.querySelector(".doc-editor:last-child input")?.focus();
    });
    document.querySelector("#ask-draft").addEventListener("click", Builder.askForDraft);
    document.querySelector("#download").addEventListener("click", () => Builder.download().catch((error) => { document.querySelector("#publish-status").textContent = `Download failed: ${error.message}`; }));
    document.querySelector("#slug").addEventListener("input", () => Builder.renderPublish());
    // A first visit opens on this challenge's own documents and the draft the assistant saved for
    // them, so the differences are the first thing on the page. ?example=<slug> opens another
    // example's saved draft, as the desk's link to Harborline does.
    const asked = new URLSearchParams(location.search).get("example");
    const slug = Builder.examples[asked]?.recorded ? asked : stored ? null : FIRST_EXAMPLE;
    const first = slug && Builder.examples[slug];
    if (first?.recorded) {
      Builder.docs = first.documents.map((d) => ({ ...d }));
      Builder.renderDocs();
      document.querySelector("#slug").value = slug;
      Builder.loadRecorded(first.recorded, false);
      const note = document.querySelector("#example-note");
      note.textContent = slug === FIRST_EXAMPLE
        ? `The assistant read the ${first.title}'s overview, Official Rules and office hour Q&A; these are the differences it found between the overview and the Official Rules, from the draft it saved. To make a Rulecard for your own call, paste its documents under Your documents below.`
        : `The assistant read the ${first.title}'s documents; these are the differences it found, from the draft it saved. To make a Rulecard for your own call, paste its documents under Your documents below.`;
      note.hidden = false;
    }
  },

  // --- documents -------------------------------------------------------------------
  // Ids come from titles, are unique, and stay fixed once the assistant has read them.
  documents() {
    const used = new Set();
    for (const doc of Builder.docs) {
      if (!doc.id) {
        let id = slugOf(doc.title) || "document";
        if (id.endsWith("_official_rules") || id === "official_rules") id = "rules";
        let n = 2;
        const base = id;
        while (used.has(id)) id = `${base}_${n++}`;
        doc.id = id;
      }
      used.add(doc.id);
    }
    return Builder.docs.filter((d) => d.text.trim()).map((d) => ({ id: d.id, title: d.title.trim() || d.id, text: d.text }));
  },

  saveDocs() {
    store.set(DOCS_KEY, Builder.docs);
    const note = document.querySelector("#example-note");
    if (note) note.hidden = true;
    Builder.renderStale();
  },

  renderExamples() {
    const list = document.querySelector("#examples");
    list.replaceChildren(...Object.entries(Builder.examples).map(([slug, example]) => {
      const load = () => {
        Builder.docs = example.documents.map((d) => ({ ...d }));
        Builder.saveDocs();
        Builder.renderDocs();
        document.querySelector("#slug").value = slug;
      };
      const button = el("button", { type: "button", class: "link", text: "Load documents" });
      button.addEventListener("click", load);
      const title = el("span", { class: "example-title", text: `${example.title}: ` });
      if (!example.recorded) return el("li", {}, title, button);
      const saved = el("button", { type: "button", class: "link", text: "Load documents and saved draft" });
      saved.addEventListener("click", () => { load(); Builder.loadRecorded(example.recorded); });
      return el("li", {}, title, button, el("span", { class: "or", text: " or " }), saved);
    }));
  },

  // A draft the assistant saved for an example in a live run goes through the same checks
  // as a new one, so the review and the download work without an AI key.
  loadRecorded(recorded, scroll = true) {
    const status = document.querySelector("#draft-status");
    const result = Builder.saveDraft(recorded.draft);
    if (!result.ok) { status.textContent = result.reason; return; }
    const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${recorded.recorded}T00:00:00Z`));
    status.textContent = `This is the draft the assistant saved for this example on ${day} (${recorded.model}). Its differences are under Differences and values at the top of the page; ask the assistant to draft it again if you change the documents.`;
    if (scroll) document.querySelector("#review").scrollIntoView({ behavior: "smooth", block: "start" });
  },

  renderDocs() {
    const box = document.querySelector("#docs");
    box.replaceChildren(...Builder.docs.map((doc, index) => {
      const title = el("input", { type: "text", value: doc.title, placeholder: "Document title, such as Official Rules", "aria-label": `Title of document ${index + 1}` });
      const text = el("textarea", { rows: "8", placeholder: "Paste the document text here.", "aria-label": `Text of document ${index + 1}` });
      text.value = doc.text;
      title.addEventListener("input", () => { doc.title = title.value; if (!Builder.draft) doc.id = ""; Builder.saveDocs(); });
      text.addEventListener("input", () => { doc.text = text.value; Builder.saveDocs(); });
      const remove = el("button", { type: "button", class: "link", text: "Remove" });
      remove.addEventListener("click", () => {
        Builder.docs.splice(index, 1);
        Builder.saveDocs();
        Builder.renderDocs();
      });
      return el("div", { class: "doc-editor" }, el("div", { class: "doc-head" }, title, Builder.docs.length > 1 ? remove : null), text);
    }));
  },

  askForDraft() {
    const status = document.querySelector("#draft-status");
    if (!Builder.documents().length) { status.textContent = "Paste at least one document first."; return; }
    const input = document.querySelector("#ns-input");
    const send = document.querySelector("#ns-send");
    if (!input || !send) { status.textContent = "The assistant has not loaded yet. See the Assistant section below."; return; }
    input.value = "Read the documents on this page, find where they disagree and save a draft Rulecard.";
    send.click();
    status.textContent = "Sent to the assistant. Its progress shows in the chat below.";
    document.querySelector("#assistant").scrollIntoView({ behavior: "smooth", block: "start" });
  },

  // --- the draft (called by website_save_draft) ---------------------------------------
  saveDraft(draft) {
    const docs = Builder.documents();
    const problems = checkDraft(draft, docs);
    if (problems.length) return { ok: false, reason: `Nothing was saved. Fix these problems and save again:\n- ${problems.join("\n- ")}`, problems };
    Builder.draft = draft;
    Builder.draftDocs = docs.map((d) => ({ ...d }));
    Builder.choices = {};
    if (!document.querySelector("#slug").value) document.querySelector("#slug").value = slugOf(draft.call.title);
    Builder.renderReview();
    document.querySelector("#draft-status").textContent = "The assistant saved a draft. Its differences are under Differences and values at the top of the page.";
    const conflicts = draft.conflicts || [];
    const settled = conflicts.filter((c) => draft.precedence && c.between.some((b) => b.doc === draft.precedence.doc)).length;
    return { ok: true, differences: conflicts.length, settled_by_the_documents: settled, for_the_organizer_to_decide: conflicts.length - settled };
  },

  card() {
    return draftToCard(Builder.draft, Builder.draftDocs, Builder.choices, {
      slug: document.querySelector("#slug").value || Builder.draft.call.title,
      official_page: document.querySelector("#official").value.trim() || "./",
    });
  },

  renderStale() {
    const note = document.querySelector("#stale");
    if (!Builder.draft) { note.hidden = true; return; }
    const now = Builder.documents();
    const changed = now.length !== Builder.draftDocs.length || now.some((d, i) => d.id !== Builder.draftDocs[i]?.id || d.text !== Builder.draftDocs[i]?.text);
    note.hidden = !changed;
  },

  renderReview() {
    document.querySelector("#review").hidden = false;
    document.querySelector("#publish").hidden = false;
    Builder.renderDifferences();
    Builder.renderValues();
    Builder.renderPublish();
    Builder.renderStale();
  },

  renderDifferences() {
    const draft = Builder.draft;
    const docTitle = (id) => Builder.draftDocs.find((d) => d.id === id)?.title || id;
    const box = document.querySelector("#differences");
    const conflicts = draft.conflicts || [];
    box.replaceChildren(...[
      el("h3", { text: conflicts.length ? `Where your documents differ (${conflicts.length})` : "Where your documents differ" }),
      draft.precedence
        ? el("p", { class: "note" }, el("span", { text: `Precedence stated in ${docTitle(draft.precedence.doc)}: ` }), el("q", { text: draft.precedence.quote }))
        : el("p", { class: "note", text: "None of your documents says which one governs when they differ. Pick the governing document for each difference, or leave it open so applicants know to ask you." }),
      conflicts.length ? null : el("p", { text: "The assistant found no differences." }),
      conflicts.map((c, i) => {
        const card = Builder.card();
        const current = card.conflicts[i].status === "open" ? "open" : (Builder.choices[i] ?? draft.precedence?.doc);
        const group = el("fieldset", { class: "choice" }, el("legend", { text: "Which one applies?" }),
          [...c.between.map((b) => b.doc), "open"].map((value) => {
            const radio = el("input", { type: "radio", name: `conflict-${i}`, value, checked: value === current });
            radio.addEventListener("change", () => { Builder.choices[i] = value; Builder.renderValues(); Builder.renderPublish(); });
            return el("label", {}, radio, el("span", { text: value === "open" ? "Leave open" : docTitle(value) }));
          }));
        return el("div", { class: "difference" },
          el("p", { class: "item", text: c.item.charAt(0).toUpperCase() + c.item.slice(1) }),
          el("div", { class: "quotes" }, c.between.map((b) => el("blockquote", {}, el("p", { text: `“${b.quote}”` }), el("cite", { text: docTitle(b.doc) })))),
          group);
      }),
    ].flat().filter(Boolean));
  },

  renderValues() {
    const card = Builder.card();
    const docTitle = (id) => card.documents.find((d) => d.id === id)?.title || id;
    const quote = (s) => (s?.quote ? el("blockquote", {}, el("p", { text: `“${s.quote}”` }), el("cite", { text: docTitle(s.doc) })) : null);
    const e = card.eligibility;
    const lines = [];
    // Rules an open difference touches are shown per document, not as settled values.
    const open = card.conflicts.filter((x) => x.status === "open");
    const covered = new Set(open.filter((x) => x.field === "eligibility").flatMap((x) => (x.readings || []).flatMap((r) => Object.keys(r.set || {}))));
    const ageWhen = (on) => (on === "entry" ? " when entering" : on === "deadline" ? " on the closing date" : "");
    const ageText = (x) => (x.max_age != null ? `${x.min_age ?? 0} to ${x.max_age}` : x.min_age != null ? `${x.min_age} or older` : x.age_of_majority ? "the age of majority where the entrant lives" : "no age limit") + (x.min_age != null || x.max_age != null || x.age_of_majority ? ageWhen(x.age_on) : "");
    const placeText = (x) => (x.mode === "all" ? "any country"
      : x.mode === "only" ? `only ${(x.subregions_only?.length ? x.subregions_only.map((code) => x.region_names?.[code] || code) : (x.list || []).map(countryName)).join(", ")}`
      : `every country except ${[...(x.list || []).map(countryName), ...(x.subregions_excluded || []).map((code) => x.region_names?.[code] || code)].join(", ")}`);
    const describeSet = (x) => [
      ("min_age" in x || "max_age" in x || "age_of_majority" in x) ? ageText(x) : null,
      "students" in x ? (x.students ? x.students.levels.map((l) => STUDENT_WORDS[l] || l).join(" or ") : "students and non-students") : null,
      x.countries ? placeText(x.countries) : null,
      x.team_size ? (x.team_size.max != null ? `teams of ${x.team_size.min} to ${x.team_size.max}` : "any team size") : null,
      "new_projects_only" in x ? (x.new_projects_only ? "new projects only" : "new or existing projects") : null,
    ].filter(Boolean).join(", ");
    const ageOpen = covered.has("min_age") || covered.has("max_age") || covered.has("age_on") || covered.has("age_of_majority");
    if ((e.min_age != null || e.max_age != null || e.age_of_majority) && !ageOpen) lines.push(["Age", ageText(e), e.sources.age]);
    if (e.guardian_consent_under != null) lines.push(["Consent", `Entrants under ${e.guardian_consent_under} need a parent or guardian's consent`, e.sources.guardian]);
    const c = e.countries;
    const regionNames = (codes) => codes.map((code) => c.region_names?.[code] || code);
    if (covered.has("countries")) { /* shown under Not decided */ }
    else if (c.mode === "all_except") lines.push(["Where", `Every country except ${[...c.list.map(countryName), ...regionNames(c.subregions_excluded)].join(", ")}`, e.sources.countries]);
    else if (c.mode === "only") lines.push(["Where", `Only ${c.subregions_only.length ? regionNames(c.subregions_only).join(", ") : c.list.map(countryName).join(", ")}`, e.sources.countries]);
    else lines.push(["Where", "Any country", e.sources.countries]);
    if (e.students && !covered.has("students")) lines.push(["Students", e.students.levels.map((l) => STUDENT_WORDS[l] || l).join(", "), e.sources.students]);
    if (!covered.has("team_size")) lines.push(["Team", e.team_size.max != null ? `${e.team_size.min} to ${e.team_size.max} people` : `${e.team_size.min} or more people`, e.sources.team_size]);
    if (e.new_projects_only && !covered.has("new_projects_only")) lines.push(["Projects", "New projects only", e.sources.new_projects]);
    if (e.excluded_groups.length) lines.push(["Not open to", e.excluded_groups.join("; "), e.sources.excluded_groups]);
    for (const c of open.filter((x) => x.field === "eligibility")) {
      const readings = (c.readings || []).map((r) => `${docTitle(r.doc)}: ${describeSet(r.set) || "no rule"}`).join("; ");
      lines.push(["Not decided", `${c.item.charAt(0).toUpperCase() + c.item.slice(1)}. ${readings ? `${readings}. ` : ""}Applicants see each document's answer and are told to ask you.`, null]);
    }
    const openFor = (field, test) => open.find((x) => x.field === field && (x.readings || []).some(test));

    const fmt = (at, tz) => new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at));
    const box = document.querySelector("#values");
    box.replaceChildren(
      el("h3", { text: "What applicants will see" }),
      el("div", { class: "values-grid" },
        el("div", {}, el("h4", { text: "Dates" }), el("ul", {}, card.deadlines.map((d) => {
          const undecided = openFor("deadlines", (r) => r.deadline?.id === d.id);
          if (undecided) return el("li", {}, el("strong", { text: `${d.label}: ` }), el("span", { text: `Not decided. ${undecided.readings.map((r) => `${docTitle(r.doc)}: ${fmt(r.deadline.at, r.deadline.tz)}`).join("; ")}.` }));
          return el("li", {}, el("strong", { text: `${d.label}: ` }), el("span", { text: `${fmt(d.at, d.tz)} (${d.tz})` }), quote(d.source));
        }))),
        el("div", {}, el("h4", { text: "Who can enter" }), el("ul", {}, lines.map(([label, value, source]) => el("li", {}, el("strong", { text: `${label}: ` }), el("span", { text: value }), quote(source))))),
        el("div", {}, el("h4", { text: "What to submit" }), el("ul", {}, card.submission.map((s) => {
          const undecided = openFor("submission", (r) => r.item?.id === s.id);
          if (undecided) return el("li", {}, el("strong", { text: "Not decided: " }), el("span", { text: `${s.label}. ${undecided.readings.map((r) => `${docTitle(r.doc)}: ${LEVEL_WORDS[r.item.level].toLowerCase()}`).join("; ")}.` }));
          return el("li", {}, el("strong", { text: `${LEVEL_WORDS[s.level]}: ` }), el("span", { text: s.label }), quote(s.sources[0]));
        }))),
        Builder.renderSamples(card),
      ),
    );
  },

  renderSamples(card) {
    return el("div", {}, el("h4", { text: "Example applicants" }),
      el("table", { class: "samples" },
        el("tbody", {}, Object.values(Builder.applicants).map((p) => {
          const result = evaluateCall(card, p, { window: false });
          return el("tr", {}, el("td", { text: p.label }), el("td", {}, el("span", { class: `verdict ${result.verdict}`, text: VERDICT_WORDS[result.verdict] })));
        }))));
  },

  renderPublish() {
    if (!Builder.draft) return;
    const card = Builder.card();
    const name = `${card.call.slug}_rulecard`;
    const docs = Object.fromEntries(Builder.draftDocs.map((d) => [d.id, d.text]));
    const problems = checkCard(card, docs);
    document.querySelector("#publish-files").replaceChildren(...["index.html, site.js, page.css and assistant.css (the call page and its assistant)", "agent-manifest.json", `${name}.network.json`, "links.json", "rulecard.json", ...card.documents.map((d) => d.file), "quote-check.js, site-actions.js and bridge/ (check_quote)", "runtime/", "vercel.json", "_headers"].map((f) => el("li", {}, el("code", { text: f }))));
    document.querySelector("#publish-address").textContent = `https://organizer.example/call/${name}`;
    const status = document.querySelector("#publish-status");
    status.textContent = problems.length ? `Fix before publishing: ${problems.join("; ")}` : "";
    document.querySelector("#download").disabled = problems.length > 0;
  },

  async download() {
    const card = Builder.card();
    const docs = Object.fromEntries(Builder.draftDocs.map((d) => [d.id, d.text]));
    const read = async (path) => {
      const response = await fetch(new URL(path, import.meta.url));
      if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
      return response.text();
    };
    const files = await bundleFiles(card, docs, read);
    const blob = new Blob([makeZip(files.map((f) => ({ name: `${card.call.slug}/${f.name}`, text: f.text })))], { type: "application/zip" });
    const link = el("a", { href: URL.createObjectURL(blob), download: `${card.call.slug}-rulecard.zip` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  },
};

// The files of the folder the builder downloads: the Rulecard, the call page with its
// assistant, and the files it shares with the project's call sites, listed in
// bundle-files.json (check_quote, its bridge and the runtime). read(path) returns a file
// of the builder's site as text. tools/bundle.mjs writes the same folder in Node.
export async function bundleFiles(card, docs, read) {
  const bundle = buildBundle(card, docs, { quoteCheck: true });
  const shared = JSON.parse(await read("bundle-files.json"));
  const json = (v) => JSON.stringify(v, null, 2) + "\n";
  return [
    { name: "index.html", text: callPage(card, { docs, network: bundle.name }) },
    { name: "agent-manifest.json", text: json(bundle.manifest) },
    { name: `${bundle.name}.network.json`, text: json(bundle.network) },
    { name: "links.json", text: json(bundle.links) },
    { name: "rulecard.json", text: json(card) },
    ...card.documents.map((d) => ({ name: d.file, text: docs[d.id].trim() + "\n" })),
    // Static hosts read these and send the CORS header other sites need.
    { name: "vercel.json", text: json({ headers: [
      { source: "/(.*)", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
      { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: SANDBOX_CSP }] },
    ] }) },
    { name: "_headers", text: `/*\n  Access-Control-Allow-Origin: *\n/runtime/sandbox-worker.js\n  Content-Security-Policy: ${SANDBOX_CSP}\n` },
    ...await Promise.all(shared.map(async ([name, from]) => ({ name, text: await read(from) }))),
    { name: "bridge/agent-manifest.json", text: json({ networks: [{ name: bundle.name }], actions: { version: 1, module: "./bridge-actions.js" } }) },
  ];
}

if (typeof window !== "undefined") {
  Builder.start().catch((error) => console.error("Builder startup failed", error));
}
