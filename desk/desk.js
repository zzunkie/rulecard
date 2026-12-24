// Rulecard Desk page: reads each call's public Rulecard and compares it with the
// visitor's situation in this browser. Nothing about the visitor is sent anywhere.
// site-actions.js imports Desk from this file, so keep the URL the page uses.

import { evaluateCall, entryStatus } from "./lib/eligibility.js";
import { describeDeadline } from "./lib/time.js";
import { COUNTRY_CODES } from "./lib/countries.js";

const PROFILE_KEY = "rulecard-desk-profile-v1";
const ADDED_KEY = "rulecard-desk-added-v1";
const ZONE_KEY = "rulecard-desk-zone-v1";
const SLOT_KEY = "rulecard-desk-slots-v1";
// The desk network's link slots (desk/network.mjs ADDED_SLOTS). An added call stored
// under a slot can be asked in the chat; the runtime reads the slot's address from the
// key below and adds its origin to the allowed peers for this browser.
const ADDED_SLOTS = ["added_call_1", "added_call_2"];
const SITE_BASE = new URL("./", import.meta.url).href.replace(/\/$/, "");
const linkKey = (slot) => `nsdeploy-link-v1::${SITE_BASE}::rulecard_desk::${slot}`;
const FETCH_TIMEOUT_MS = 10000;

const VERDICT_WORDS = { eligible: "Yes", not_eligible: "No", needs_check: "Needs check" };
const LEVEL_WORDS = { must: "Required", should: "Recommended", may: "Optional" };
const STUDENT_WORDS = { any: "any student", high_school: "high school students", high_school_senior: "high school seniors", undergraduate: "undergraduates", graduate: "graduate students" };

const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private window: keep working without saving */ }
  },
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

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`${new URL(url).host} responded with HTTP ${response.status} for ${new URL(url).pathname}.`);
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw new Error(`${new URL(url).host} did not respond within ${FETCH_TIMEOUT_MS / 1000} seconds.`);
    if (error instanceof TypeError) throw new Error(`Could not read ${new URL(url).host}. The site may be down or may block other sites (CORS).`);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// A Rulecard URL is the folder that holds agent-manifest.json, then the network name.
// A bare folder URL also works when its manifest publishes one Rulecard.
export function parseRulecardUrl(raw) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { throw new Error("Enter a full https:// address."); }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Rulecard addresses use https://.");
  u.hash = ""; u.search = "";
  if (u.pathname.endsWith("/")) return { folder: u.href, name: null };
  const name = u.pathname.split("/").pop();
  return { folder: new URL("./", u).href, name };
}

async function loadRulecard(url) {
  const { folder, name } = parseRulecardUrl(url);
  const manifest = await fetchJson(new URL("agent-manifest.json", folder).href);
  const networks = Array.isArray(manifest.networks) ? manifest.networks : [];
  const entry = name ? networks.find((n) => n.name === name) : networks.length === 1 ? networks[0] : null;
  if (!entry) throw new Error(name ? `${new URL(folder).host} publishes no network named ${name}.` : `Give the full Rulecard address, ending in the network name.`);
  if (!manifest.rulecard?.data && !manifest.rulecard?.card) throw new Error(`${entry.name} is an agent network, but it publishes no Rulecard.`);
  // Prefer the card inlined in the manifest, which every spec host serves with CORS.
  const card = manifest.rulecard.data || await fetchJson(new URL(manifest.rulecard.card, folder).href);
  if (card.schema !== "rulecard/0") throw new Error(`Unknown Rulecard format "${card.schema}".`);
  return {
    url: `${folder}${entry.name}`,
    folder,
    network: entry.name,
    card,
    cardUrl: new URL(manifest.rulecard.card || "agent-manifest.json", folder).href,
    official: new URL(card.call.official_page || "./", folder).href,
  };
}

// A listed call's Rulecard comes in calls.json, built from the same file as the call's
// own site, so the desk contacts no other site before the visitor asks (spec §3.2).
function listedRulecard({ url, card }) {
  const { folder, name } = parseRulecardUrl(url);
  return { url, folder, network: name, card, cardUrl: new URL("rulecard.json", folder).href, official: new URL(card.call.official_page || "./", folder).href };
}

export const Desk = {
  calls: [], // [{url, title, status: "waiting"|"loading"|"ready"|"failed", data, error}]
  profile: {},

  zoneSetting: null,

  // The time zone is a display setting, kept apart from the visitor's situation.
  zone() {
    return Desk.zoneSetting || Intl.DateTimeFormat().resolvedOptions().timeZone;
  },

  async start() {
    // Earlier versions saved an age; the form now asks for the date of birth.
    const stored = store.get(PROFILE_KEY, null);
    const { age, ...saved } = stored || {};
    Desk.profile = saved;
    Desk.zoneSetting = store.get(ZONE_KEY, null);
    let listed = [];
    try { listed = await fetchJson(new URL("calls.json", import.meta.url).href); } catch (error) { console.error(error); }
    const added = store.get(ADDED_KEY, []);
    const urls = [...listed.map((c) => c.url), ...added.filter((u) => !listed.some((c) => c.url === u))];
    const slots = store.get(SLOT_KEY, {});
    Desk.calls = urls.map((url) => {
      const entry = listed.find((c) => c.url === url);
      const data = entry?.card ? listedRulecard(entry) : null;
      return {
        url,
        title: entry?.title || new URL(url).host,
        status: data ? "ready" : "waiting",
        data,
        listed: Boolean(entry),
        slot: Object.keys(slots).find((slot) => slots[slot] === url) || null,
      };
    });
    Desk.fillForm();
    const examples = await Desk.fillExamples();
    // A first visit shows the applicant in the recorded answer, so the table and the
    // answer below it read the same situation.
    const first = examples?.P6 || examples?.P2;
    if (!stored && first) Desk.showExample(first);
    Desk.render();
    // Calls the visitor added on an earlier visit are read again from their sites.
    Desk.readAll(Desk.calls.filter((call) => call.status !== "ready"));
    document.querySelector("#profile").addEventListener("input", Desk.onProfileInput);
    document.querySelector("#zone").addEventListener("input", (event) => {
      Desk.zoneSetting = event.target.value;
      store.set(ZONE_KEY, Desk.zoneSetting);
      Desk.render();
    });
    document.querySelector("#add-call").addEventListener("submit", Desk.onAdd);
  },

  // --- reading Rulecards -------------------------------------------------------
  async readAll(calls) {
    for (const call of calls) call.status = "loading";
    Desk.render();
    await Promise.all(calls.map(async (call) => {
      try {
        call.data = await loadRulecard(call.url);
        call.url = call.data.url;
        call.title = call.data.card.call.title;
        call.status = "ready";
      } catch (error) {
        call.status = "failed";
        call.error = error.message;
      }
      Desk.render();
    }));
    Desk.fillRegions();
  },

  async onAdd(event) {
    event.preventDefault();
    const input = document.querySelector("#add-url");
    const status = document.querySelector("#add-status");
    let parsed;
    try { parsed = parseRulecardUrl(input.value); } catch (error) { status.textContent = error.message; return; }
    const url = parsed.name ? `${parsed.folder}${parsed.name}` : parsed.folder;
    if (Desk.calls.some((c) => c.url === url)) { status.textContent = "That call is already in the table."; return; }
    const call = { url, title: new URL(url).host, status: "waiting" };
    Desk.calls.push(call);
    status.textContent = `Reading ${new URL(url).host}…`;
    await Desk.readAll([call]);
    if (call.status === "ready" && Desk.calls.some((c) => c !== call && c.url === call.url)) {
      Desk.calls = Desk.calls.filter((c) => c !== call);
      Desk.render();
      status.textContent = "That call is already in the table.";
      return;
    }
    if (call.status === "ready") {
      store.set(ADDED_KEY, [...store.get(ADDED_KEY, []), call.url]);
      const slots = store.get(SLOT_KEY, {});
      const free = ADDED_SLOTS.find((slot) => !slots[slot]);
      if (free) {
        try { localStorage.setItem(linkKey(free), call.url); } catch { /* chat keeps the listed calls only */ }
        store.set(SLOT_KEY, { ...slots, [free]: call.url });
        call.slot = free;
        status.textContent = `Added ${call.title}. The assistant can ask its Rulecard too.`;
      } else {
        status.textContent = `Added ${call.title} to the table. The assistant asks at most ${ADDED_SLOTS.length} added calls.`;
      }
      input.value = "";
    } else {
      status.textContent = call.error;
      Desk.calls = Desk.calls.filter((c) => c !== call);
      Desk.render();
    }
  },

  // --- the visitor's situation ---------------------------------------------------
  fillForm() {
    const form = document.querySelector("#profile");
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const countries = COUNTRY_CODES.map((code) => [code, names.of(code)]).sort((a, b) => a[1].localeCompare(b[1]));
    form.country.append(...countries.map(([code, name]) => el("option", { value: code, text: name })));
    const zones = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [Desk.zone()];
    if (!zones.includes(Desk.zone())) zones.unshift(Desk.zone());
    const zoneSelect = document.querySelector("#zone");
    zoneSelect.append(...zones.map((z) => el("option", { value: z, text: z.replaceAll("_", " ") })));
    zoneSelect.value = Desk.zone();
    Desk.writeForm();
  },

  writeForm() {
    const form = document.querySelector("#profile");
    const p = Desk.profile;
    form.country.value = p.country || "";
    form.birth_date.value = p.birth_date || "";
    form.affiliated.value = p.affiliated || "";
    form.student_level.value = p.student_level || "";
    form.team_size.value = p.team_size ?? "";
    form.project.value = p.project || "";
    Desk.fillRegions();
  },

  // Regions are offered only where a loaded call treats part of a country differently.
  fillRegions() {
    const form = document.querySelector("#profile");
    const field = document.querySelector("#region-field");
    const country = Desk.profile.country;
    const regions = new Map();
    for (const call of Desk.calls) {
      const c = call.data?.card.eligibility?.countries;
      if (!c || !country) continue;
      for (const code of [...(c.subregions_excluded || []), ...(c.subregions_only || [])]) {
        if (code.startsWith(`${country}-`)) regions.set(code, c.region_names?.[code] || code);
      }
    }
    if (!regions.size) {
      field.hidden = true;
      form.subregion.replaceChildren();
      return;
    }
    const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    form.subregion.replaceChildren(
      el("option", { value: "", text: "Choose…" }),
      ...[...regions].map(([code, name]) => el("option", { value: code, text: capital(name) })),
      el("option", { value: `${country}-other`, text: "Another state or region" }),
    );
    form.subregion.value = Desk.profile.subregion?.startsWith(`${country}-`) ? Desk.profile.subregion : "";
    field.hidden = false;
  },

  onProfileInput() {
    const form = document.querySelector("#profile");
    const num = (v) => (v === "" ? undefined : Number(v));
    const countryChanged = form.country.value !== (Desk.profile.country || "");
    Desk.profile = {
      country: form.country.value || undefined,
      subregion: countryChanged ? undefined : form.subregion.value || undefined,
      birth_date: form.birth_date.value || undefined,
      affiliated: form.affiliated.value || undefined,
      student_level: form.student_level.value || undefined,
      team_size: num(form.team_size.value),
      project: form.project.value || undefined,
    };
    store.set(PROFILE_KEY, Desk.profile);
    document.querySelector("#profile-note").textContent = "";
    if (countryChanged) Desk.fillRegions();
    Desk.render();
  },

  async fillExamples() {
    let examples = {};
    try { examples = await fetchJson(new URL("examples.json", import.meta.url).href); } catch { return; }
    const list = document.querySelector("#examples");
    list.replaceChildren(...Object.values(examples).map((example) => {
      const button = el("button", { type: "button", class: "link", text: example.label });
      button.addEventListener("click", () => {
        Desk.showExample(example);
        store.set(PROFILE_KEY, Desk.profile);
        Desk.render();
      });
      return el("li", {}, button);
    }));
    return examples;
  },

  showExample(example) {
    const { label, ...profile } = example;
    Desk.profile = profile;
    Desk.writeForm();
    document.querySelector("#profile-note").textContent = `Showing an example applicant: ${label.charAt(0).toLowerCase() + label.slice(1)}. Change any field to use your own situation.`;
  },

  // --- the table -----------------------------------------------------------------
  render() {
    const table = document.querySelector("#calls-table");
    table.querySelectorAll("tbody").forEach((b) => b.remove());
    for (const call of Desk.calls) table.append(Desk.renderCall(call));
    Desk.sinceRecorded();
  },

  // The recorded answer below the chat was asked on 9 December 2026. Under it, name the
  // listed calls whose entry has closed since, with the same calculation as the table.
  sinceRecorded() {
    const note = document.querySelector("#since-recorded");
    if (!note) return;
    const changed = Desk.calls.filter((c) => c.listed && c.status === "ready")
      .map((c) => ({ title: c.data.card.call.title, entry: entryStatus(c.data.card) }))
      .filter((c) => c.entry.state !== "open");
    note.hidden = !changed.length;
    note.textContent = changed.length ? `Since this answer was recorded: ${changed.map((c) => `${c.title}: ${c.entry.text}`).join(" ")} The table above uses today's date.` : "";
  },

  renderCall(call) {
    const body = el("tbody", { class: `call ${call.status}` });
    const host = new URL(call.url).host;
    if (call.status !== "ready") {
      const message = { waiting: "Reading…", loading: "Reading…", failed: call.error }[call.status];
      body.append(el("tr", {},
        el("th", { scope: "row", "data-label": "Call" }, el("span", { class: "call-title", text: call.title }), el("span", { class: "host", text: host })),
        el("td", { colspan: "4", class: "pending", text: message })));
      return body;
    }
    const { card } = call.data;
    const docTitle = (id) => card.documents.find((d) => d.id === id)?.title || id;
    const result = evaluateCall(card, Desk.profile);
    const zone = Desk.zone();
    const deadline = card.deadlines.find((d) => d.id === "submission") || card.deadlines[card.deadlines.length - 1];
    const due = deadline ? describeDeadline(deadline, zone) : null;
    const items = card.submission || [];
    // A long list stays in the details; the table shows the first six must and should items.
    const shownItems = items.length > 6 ? items.filter((i) => i.level !== "may").slice(0, 6) : items;
    const conflicts = card.conflicts || [];
    const open = conflicts.filter((c) => c.status === "open");
    // A deadline the documents disagree on, with nothing deciding it, shows every reading.
    const openDeadline = deadline && open.find((c) => c.field === "deadlines" && (c.readings || []).some((r) => r.deadline?.id === deadline.id));

    const detailId = `detail-${call.network}`;
    const toggle = el("button", { type: "button", class: "link", "aria-expanded": "false", "aria-controls": detailId, text: "Sources and details" });

    const reason = Desk.summary(result);
    const pub = Desk.publisher(call);
    const main = el("tr", { class: "main" },
      el("th", { scope: "row", "data-label": "Call" },
        el("a", { class: "call-title", href: call.data.official, target: "_blank", rel: "noopener", text: card.call.title }),
        el("span", { class: "host", text: pub.line }),
        toggle),
      el("td", { "data-label": "Can you enter?" },
        el("span", { class: `verdict ${result.verdict}`, text: VERDICT_WORDS[result.verdict] }),
        reason ? el("span", { class: "why", text: reason }) : null),
      openDeadline ? el("td", { "data-label": "Deadline (your time zone)" },
        el("span", { class: "warn", text: "Not decided" }),
        ...openDeadline.readings.map((r) => el("span", { class: "sub", text: `${docTitle(r.doc)}: ${Desk.formatDate(r.deadline.at, zone)} ${Desk.formatTime(r.deadline.at, zone)}` }))) :
      el("td", { "data-label": "Deadline (your time zone)" },
        due ? el("span", { class: "when", text: Desk.formatDate(deadline.at, zone) }) : el("span", { text: "Not stated" }),
        due ? el("span", { text: Desk.formatTime(deadline.at, zone) }) : null,
        due ? el("span", { class: "sub", text: due.passed ? "Closed" : result.entry?.state === "registration_closed" ? `Registered teams only · ${due.days_left} days left` : `${due.days_left} days left` }) : null,
        result.entry?.state === "open" && result.entry.deadline && result.entry.deadline !== deadline ? el("span", { class: "sub", text: `Register by ${Desk.formatDate(result.entry.deadline.at, zone)} ${Desk.formatTime(result.entry.deadline.at, zone)}` }) : null),
      el("td", { "data-label": "What to submit" },
        items.length
          ? el("ul", { class: "items" }, shownItems.map((i) => el("li", { class: `level-${i.level}`, text: i.level === "must" ? (i.label || i.detail) : `${LEVEL_WORDS[i.level]}: ${i.label || i.detail}` })))
          : el("span", { text: "Not stated" }),
        shownItems.length < items.length ? el("span", { class: "sub", text: `${items.length - shownItems.length} more under Sources and details` }) : null),
      el("td", { "data-label": "Organizer's documents" },
        el("span", { class: open.length ? "warn" : "", text: conflicts.length ? `${conflicts.length} ${conflicts.length === 1 ? "difference" : "differences"}` : "Consistent" }),
        conflicts.length ? el("span", { class: "sub", text: open.length ? (pub.kind === "unofficial" || pub.kind === "unconfirmed" ? `${open.length} not settled by the documents` : `${open.length} not decided by the organizer`) : Desk.precedenceLine(card, docTitle, pub) } ) : null),
    );

    const detail = el("tr", { class: "detail", id: detailId, hidden: true }, el("td", { colspan: "5" }, Desk.renderDetail(call, result, docTitle, zone)));
    toggle.addEventListener("click", () => {
      const showing = detail.hidden;
      detail.hidden = !showing;
      toggle.setAttribute("aria-expanded", String(showing));
    });
    body.append(main, detail);
    return body;
  },

  summary(result) {
    if (result.verdict === "needs_check") {
      const missing = result.checks.filter((c) => c.ok === null).map((c) => c.text);
      return missing[0] || "";
    }
    if (result.verdict === "not_eligible") return result.checks.filter((c) => c.ok === false).map((c) => c.text).join(" ");
    return [...result.conditions.map((c) => (c.endsWith(".") ? c : `With ${c}.`)), ...(result.basis || [])].join(" ");
  },

  // What the table says about each call, for when the assistant has no model to answer with
  // (site.js). now is the day to judge on, today by default.
  withoutModel(calls = Desk.calls, profile = Desk.profile, now = undefined) {
    return calls.filter((call) => call.status === "ready").map((call) => {
      const { card } = call.data;
      const result = evaluateCall(card, profile, { today: now });
      const reason = Desk.summary(result);
      const unconfirmed = Desk.publisher(call).kind === "unconfirmed" ? " (organizer not confirmed)" : "";
      return { title: `${card.call.title}${unconfirmed}`, verdict: VERDICT_WORDS[result.verdict], reason };
    });
  },

  precedenceLine(card, docTitle, pub) {
    const stated = card.precedence?.stated_in;
    return stated ? `Governed by ${docTitle(stated)}` : pub?.kind === "unconfirmed" ? "Settled by the Rulecard's publisher" : "Settled by the organizer";
  },

  // Who made a call's Rulecard, as far as the desk can tell. A card is taken at its word
  // when it says it is unofficial or a fictional example. Otherwise only a call the desk
  // lists itself can count as the organizer's, and only when it is served from the site its
  // official page is on. A call added by URL names its own organizer and official page, so
  // matching addresses prove nothing there: the desk says only where the card is published.
  publisher(call) {
    const { card } = call.data;
    const host = new URL(call.url).host;
    if (!call.listed) {
      if (card.call.unofficial) return { kind: "unofficial", by: `the site at ${host}, whose card says it is unofficial and not from the organizer`, line: `${card.call.organizer} · unofficial Rulecard at ${host}` };
      if (card.call.fictional) return { kind: "fictional", by: `the site at ${host}, whose card says it is a fictional example call`, line: `${card.call.organizer} · fictional example at ${host}` };
      return { kind: "unconfirmed", by: `the site at ${host}, which is not confirmed as the organizer`, line: `Published at ${host} · lists ${card.call.organizer} as organizer (not confirmed)` };
    }
    if (card.call.unofficial) return { kind: "unofficial", by: `${card.call.unofficial.publisher}, not the organizer`, line: `${card.call.organizer} · unofficial Rulecard at ${host}` };
    if (card.call.fictional) return { kind: "fictional", by: "the Rulecard project, for a fictional example call", line: `${card.call.organizer} · fictional example at ${host}` };
    const strip = (h) => h.replace(/^www\./, "");
    const own = strip(new URL(call.url).hostname);
    const official = strip(new URL(call.data.official).hostname);
    if (own === official || own.endsWith(`.${official}`) || official.endsWith(`.${own}`)) return { kind: "organizer", by: "the organizer", line: `${card.call.organizer} · ${host}` };
    return { kind: "unconfirmed", by: `the site at ${host}, which is not the official page's site (${official}), so it is not confirmed as the organizer`, line: `Names ${card.call.organizer} · Rulecard at ${host}, not on ${official}` };
  },

  formatDate(at, zone) {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(new Date(at));
  },

  formatTime(at, zone) {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at));
  },

  formatWhen(at, zone) {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(at));
  },

  renderDetail(call, result, docTitle, zone) {
    const { card } = call.data;
    const quote = (source) => source?.quote
      ? el("blockquote", {}, el("p", { text: `“${source.quote}”` }), el("cite", { text: docTitle(source.doc) }))
      : null;
    const mark = { true: "✓", false: "✕", null: "?" };

    const eligibility = el("div", { class: "block" }, el("h3", { text: "Who can enter" }));
    if (result.readings.length && result.checks.some((c) => c.id === "documents_disagree")) {
      eligibility.append(el("p", { class: "warn", text: result.checks.find((c) => c.id === "documents_disagree").text }));
      eligibility.append(el("ul", { class: "readings" }, result.readings.map((r) => el("li", {},
        el("span", { class: `verdict ${r.verdict}`, text: `${docTitle(r.from[0].doc)}: ${VERDICT_WORDS[r.verdict]}${r.verdict === "eligible" && r.conditions.length ? `, with ${r.conditions.join(" and ")}` : ""}` }),
        quote(r.from[0])))));
    } else {
      eligibility.append(el("ul", { class: "checks" }, result.checks.map((c) => el("li", { class: `ok-${c.ok}` },
        el("span", { class: "mark", "aria-hidden": "true", text: mark[c.ok] }),
        el("span", { text: c.text }),
        quote(c.source)))));
      if (!result.checks.length) eligibility.append(el("p", { text: "No conditions apply to your situation." }));
    }
    for (const note of result.notes) eligibility.append(el("p", { class: "sub", text: note }));
    const levels = card.eligibility?.students?.levels;
    if (levels && !result.readings.length) eligibility.append(el("p", { class: "sub", text: `Students: ${levels.map((l) => STUDENT_WORDS[l] || l).join(", ")}.` }));

    const dates = el("div", { class: "block" }, el("h3", { text: "Dates" }), el("ul", { class: "dates" }, card.deadlines.map((d) => el("li", {},
      el("strong", { text: d.label || d.id }),
      el("span", { text: ` ${Desk.formatWhen(d.at, zone)}` }),
      el("span", { class: "sub", text: ` Official: ${Desk.formatWhen(d.at, d.tz)} (${d.tz})` }),
      quote(d.source)))));

    const submit = el("div", { class: "block" }, el("h3", { text: "What to submit" }), el("ul", {}, (card.submission || []).map((i) => el("li", {},
      el("strong", { text: `${LEVEL_WORDS[i.level] || i.level}: ` }), el("span", { text: i.label || i.detail }), quote(i.sources?.[0])))));

    const differences = el("div", { class: "block" }, el("h3", { text: "Where the organizer's documents differ" }));
    if (!(card.conflicts || []).length) differences.append(el("p", { text: "The Rulecard lists no differences between this call's documents." }));
    for (const c of card.conflicts || []) {
      differences.append(el("div", { class: "conflict" },
        el("p", {}, el("strong", { text: c.item.charAt(0).toUpperCase() + c.item.slice(1) })),
        c.between.map(quote),
        el("p", { class: c.status === "open" ? "warn" : "resolution", text: c.status === "open" ? "Not decided by the organizer. Ask them before you rely on either text." : c.resolution })));
    }

    const links = el("p", { class: "links" },
      el("a", { href: call.data.official, target: "_blank", rel: "noopener", text: Desk.publisher(call).kind === "unconfirmed" ? "Official page listed in this Rulecard" : "Official page" }), " · ",
      card.call.unofficial ? el("a", { href: call.data.folder, target: "_blank", rel: "noopener", text: "Unofficial Rulecard page" }) : null, card.call.unofficial ? " · " : null,
      el("a", { href: call.data.cardUrl, target: "_blank", rel: "noopener", text: "rulecard.json" }), " · ",
      el("span", { text: `Agent: ${call.url}` }));

    return el("div", { class: "detail-grid" }, eligibility, dates, submit, differences, links);
  },
};

if (typeof window !== "undefined") {
  Desk.start().catch((error) => console.error("Desk startup failed", error));
}
