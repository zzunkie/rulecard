// Rulecard Desk page: reads each call's public Rulecard and compares it with the
// visitor's situation in this browser. Nothing about the visitor is sent anywhere.
// site-actions.js imports Desk from this file, so keep the URL the page uses.

import { evaluateCall } from "./lib/eligibility.js";
import { describeDeadline } from "./lib/time.js";
import { COUNTRY_CODES } from "./lib/countries.js";

const PROFILE_KEY = "rulecard-desk-profile-v1";
const ADDED_KEY = "rulecard-desk-added-v1";
const ZONE_KEY = "rulecard-desk-zone-v1";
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
    if (!response.ok) throw new Error(`${new URL(url).host} answered ${response.status} for ${new URL(url).pathname}`);
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw new Error(`${new URL(url).host} did not answer within ${FETCH_TIMEOUT_MS / 1000} seconds`);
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

export const Desk = {
  calls: [], // [{url, title, status: "waiting"|"loading"|"ready"|"failed", data, error}]
  profile: {},

  zoneSetting: null,

  // The time zone is a display setting, kept apart from the visitor's situation.
  zone() {
    return Desk.zoneSetting || Intl.DateTimeFormat().resolvedOptions().timeZone;
  },

  async start() {
    Desk.profile = store.get(PROFILE_KEY, {});
    Desk.zoneSetting = store.get(ZONE_KEY, null);
    let listed = [];
    try { listed = await fetchJson(new URL("calls.json", import.meta.url).href); } catch (error) { console.error(error); }
    const added = store.get(ADDED_KEY, []);
    const urls = [...listed.map((c) => c.url), ...added.filter((u) => !listed.some((c) => c.url === u))];
    Desk.calls = urls.map((url) => ({ url, title: listed.find((c) => c.url === url)?.title || new URL(url).host, status: "waiting" }));
    Desk.fillForm();
    await Desk.fillExamples();
    Desk.renderReadLine();
    Desk.render();
    document.querySelector("#profile").addEventListener("input", Desk.onProfileInput);
    document.querySelector("#zone").addEventListener("input", (event) => {
      Desk.zoneSetting = event.target.value;
      store.set(ZONE_KEY, Desk.zoneSetting);
      Desk.render();
    });
    document.querySelector("#add-call").addEventListener("submit", Desk.onAdd);
  },

  // --- reading Rulecards -------------------------------------------------------
  renderReadLine() {
    const line = document.querySelector("#read-line");
    line.replaceChildren();
    const waiting = Desk.calls.filter((c) => c.status === "waiting");
    if (!waiting.length) return;
    const hosts = [...new Set(waiting.map((c) => new URL(c.url).host))];
    const button = el("button", { type: "button", text: waiting.length === 1 ? "Read this Rulecard" : `Read these ${waiting.length} Rulecards` });
    button.addEventListener("click", () => Desk.readAll(waiting));
    line.append(
      el("p", { text: `To fill the table, this page reads the public Rulecard files on ${hosts.join(", ")}.` }),
      button,
    );
  },

  async readAll(calls) {
    for (const call of calls) call.status = "loading";
    Desk.renderReadLine();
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
    if (call.status === "ready") {
      status.textContent = `Added ${call.title}.`;
      store.set(ADDED_KEY, [...store.get(ADDED_KEY, []), call.url]);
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
    form.age.value = p.age ?? "";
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
      el("option", { value: `${country}-other`, text: "Somewhere else" }),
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
      age: num(form.age.value),
      student_level: form.student_level.value || undefined,
      team_size: num(form.team_size.value),
      project: form.project.value || undefined,
    };
    store.set(PROFILE_KEY, Desk.profile);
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
        const { label, ...profile } = example;
        Desk.profile = profile;
        store.set(PROFILE_KEY, Desk.profile);
        Desk.writeForm();
        Desk.render();
      });
      return el("li", {}, button);
    }));
  },

  // --- the table -----------------------------------------------------------------
  render() {
    const table = document.querySelector("#calls-table");
    table.querySelectorAll("tbody").forEach((b) => b.remove());
    for (const call of Desk.calls) table.append(Desk.renderCall(call));
  },

  renderCall(call) {
    const body = el("tbody", { class: `call ${call.status}` });
    const host = new URL(call.url).host;
    if (call.status !== "ready") {
      const message = { waiting: "Not read yet. Use the Read button above the table.", loading: "Reading…", failed: call.error }[call.status];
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
    const conflicts = card.conflicts || [];
    const open = conflicts.filter((c) => c.status === "open");

    const detailId = `detail-${call.network}`;
    const toggle = el("button", { type: "button", class: "link", "aria-expanded": "false", "aria-controls": detailId, text: "Sources and details" });

    const reason = Desk.summary(result);
    const main = el("tr", { class: "main" },
      el("th", { scope: "row", "data-label": "Call" },
        el("a", { class: "call-title", href: call.data.official, target: "_blank", rel: "noopener", text: card.call.title }),
        el("span", { class: "host", text: `${card.call.organizer} · ${host}` }),
        toggle),
      el("td", { "data-label": "Can you enter?" },
        el("span", { class: `verdict ${result.verdict}`, text: VERDICT_WORDS[result.verdict] }),
        reason ? el("span", { class: "why", text: reason }) : null),
      el("td", { "data-label": "Deadline in your time" },
        due ? el("span", { class: "when", text: Desk.formatDate(deadline.at, zone) }) : el("span", { text: "Not stated" }),
        due ? el("span", { text: Desk.formatTime(deadline.at, zone) }) : null,
        due ? el("span", { class: "sub", text: due.passed ? "Closed" : `${due.days_left} days left` }) : null),
      el("td", { "data-label": "What to submit" },
        items.length
          ? el("ul", { class: "items" }, items.map((i) => el("li", { class: `level-${i.level}`, text: i.level === "must" ? (i.label || i.detail) : `${LEVEL_WORDS[i.level]}: ${i.label || i.detail}` })))
          : el("span", { text: "Not stated" })),
      el("td", { "data-label": "Organizer's documents" },
        el("span", { class: open.length ? "warn" : "", text: conflicts.length ? `${conflicts.length} ${conflicts.length === 1 ? "difference" : "differences"}` : "Consistent" }),
        conflicts.length ? el("span", { class: "sub", text: open.length ? `${open.length} not decided by the organizer` : Desk.precedenceLine(card, docTitle) } ) : null),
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
    if (result.conditions.length) return `With ${result.conditions.join(" and ")}.`;
    return "";
  },

  precedenceLine(card, docTitle) {
    const stated = card.precedence?.stated_in;
    return stated ? `Governed by ${docTitle(stated)}` : "Settled by the organizer";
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
      eligibility.append(el("p", { class: "warn", text: result.checks[0].text }));
      eligibility.append(el("ul", { class: "readings" }, result.readings.map((r) => el("li", {},
        el("span", { class: `verdict ${r.verdict}`, text: `${docTitle(r.from[0].doc)}: ${VERDICT_WORDS[r.verdict]}${r.verdict === "eligible" && r.conditions.length ? `, if ${r.conditions.join(" and ")}` : ""}` }),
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
      el("a", { href: call.data.official, target: "_blank", rel: "noopener", text: "Official page" }), " · ",
      el("a", { href: call.data.cardUrl, target: "_blank", rel: "noopener", text: "rulecard.json" }), " · ",
      el("span", { text: `Agent: ${call.url}` }));

    return el("div", { class: "detail-grid" }, eligibility, dates, submit, differences, links);
  },
};

if (typeof window !== "undefined") {
  Desk.start().catch((error) => console.error("Desk startup failed", error));
}
