// The page a call publishes with its Rulecard. Plain functions with no Node or DOM
// imports, so the assemble script and Rulecard Builder's download share them.
import { callName } from "./rulecard-build.js";

export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// A small Markdown subset: headings, paragraphs, bullet and numbered lists.
export function markdown(text, { dropTitle }) {
  const blocks = text.trim().split(/\n\s*\n/);
  const html = [];
  blocks.forEach((block, i) => {
    // Within a block, runs of "- " lines become a list, runs of "1. " lines an ordered
    // list, a "#" line a heading, and other lines a paragraph, so a list right under a
    // line such as "Who can participate" still renders as a list.
    const runs = [];
    for (const line of block.split("\n")) {
      const kind = /^#{1,3}\s+/.test(line) ? "h" : /^-\s+/.test(line) ? "ul" : /^\d+\.\s+/.test(line) ? "ol" : "p";
      const last = runs[runs.length - 1];
      if (last && last.kind === kind && kind !== "h") last.lines.push(line);
      else runs.push({ kind, lines: [line] });
    }
    runs.forEach((run, j) => {
      if (run.kind === "h") {
        const [, marks, text] = /^(#{1,3})\s+(.*)$/.exec(run.lines[0]);
        if (dropTitle && i === 0 && j === 0 && marks === "#") return;
        const level = Math.min(marks.length + 1, 4);
        html.push(`<h${level}>${escapeHtml(text)}</h${level}>`);
      } else if (run.kind === "ul") {
        html.push(`<ul>${run.lines.map((l) => `<li>${escapeHtml(l.replace(/^-\s+/, ""))}</li>`).join("")}</ul>`);
      } else if (run.kind === "ol") {
        // Keep the document's own numbers: a numbered paragraph can stand alone in its block.
        const start = Number(/^(\d+)\./.exec(run.lines[0])[1]);
        html.push(`<ol${start === 1 ? "" : ` start="${start}"`}>${run.lines.map((l) => `<li>${escapeHtml(l.replace(/^\d+\.\s+/, ""))}</li>`).join("")}</ol>`);
      } else {
        html.push(`<p>${run.lines.map(escapeHtml).join("<br>")}</p>`);
      }
    });
  });
  return html.join("\n");
}

// A call's page: its documents, its Rulecard files and the assistant that asks its
// network. tools/assemble.mjs writes it for the project's own call sites, and Rulecard
// Builder puts it in the folder it downloads. docs maps each document id to its text.
// fictional marks an example call, by default when the card says so; funded says the site runs its own model
// router, so visitors need no key; networkUrl is the network's address when it is known.
export function callPage(card, { docs, network, networkUrl = null, recorded = "", fictional = card.call.fictional === true, funded = false }) {
  const unofficial = card.call.unofficial || null;
  const sourceOf = (id) => unofficial?.sources?.find((s) => s.doc === id) || null;
  const readDay = unofficial ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${unofficial.read_at}T00:00:00Z`)) : null;
  const deadline = card.deadlines.find((d) => d.id === "submission");
  const when = deadline
    ? new Intl.DateTimeFormat("en-US", { timeZone: deadline.tz, year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(deadline.at))
    : null;
  // Show the lower-ranked pages (overview, guide) first, as a call's website does.
  const ranked = card.documents.every((d) => d.rank != null);
  const pageOrder = ranked ? [...card.documents].sort((a, b) => b.rank - a.rank) : card.documents;
  const sections = pageOrder.map((d) => {
    const text = docs[d.id];
    const src = sourceOf(d.id);
    const from = src ? `<p class="source">Copied from <a href="${escapeHtml(src.url)}" target="_blank" rel="noopener">${escapeHtml(src.title)}</a> on Devpost${src.part ? ` (${escapeHtml(src.part)})` : ""}, read ${escapeHtml(readDay)}.</p>\n` : "";
    return `<section class="doc" id="doc-${escapeHtml(d.id)}"><h2>${escapeHtml(d.title)}</h2>\n${from}${markdown(text, { dropTitle: true })}\n</section>`;
  }).join("\n");
  // An unofficial Rulecard's page exists to be asked, so its assistant comes before the copied documents.
  const assistantSection = `      <section id="assistant" class="assistant" aria-labelledby="assistant-heading">
        <h2 id="assistant-heading">Ask the ${unofficial ? "unofficial " : ""}${escapeHtml(card.call.title)} rules desk</h2>
${funded ? `        <p class="assistant-note">Set your own API key or connect Otari or OpenRouter in AI model settings below; otherwise the assistant uses Claude Haiku 5.5 on a limited free allowance.</p>\n` : ""}${recorded || ""}
        <p id="assistant-status" role="status">Loading the assistant…</p>
        <div id="agent-app">
          <div data-ns-slot="header"></div>
          <div class="assistant-panels">
            <div data-ns-slot="chat"></div>
            <div data-ns-slot="agents"></div>
          </div>
          <div data-ns-slot="settings"></div>
        </div>
      </section>`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(card.call.title)}${fictional ? " (fictional example)" : ""}</title>
    <meta name="description" content="${escapeHtml(unofficial ? `An unofficial Rulecard for ${callName(card)}, made from its public Devpost pages.` : fictional ? `${card.call.title}, a fictional example call published with a Rulecard.` : `The documents of ${callName(card)}, with a Rulecard assistant that answers from them.`)}">
    <link rel="icon" href="data:,">
    <link rel="stylesheet" href="page.css">
    <link rel="stylesheet" href="assistant.css">
    <script type="module" src="site.js"></script>
  </head>
  <body>
    <header class="top">
      <p class="kicker">${unofficial ? escapeHtml(unofficial.kicker || "Unofficial Rulecard · Made by an entrant") : fictional ? `Fictional example call · ${escapeHtml(card.call.organizer)}` : escapeHtml(card.call.organizer || "Rulecard")}</p>
      <h1>${escapeHtml(card.call.title)}</h1>
      ${when ? `<p class="deadline">${escapeHtml(deadline.label || "Deadline")}: ${escapeHtml(when)}</p>` : ""}
      ${unofficial ? `<p class="unofficial">Made by ${escapeHtml(unofficial.publisher)} from the public Devpost pages on ${escapeHtml(readDay)}; not published or reviewed by ${escapeHtml(card.call.organizer)}. Official challenge page: <a href="${escapeHtml(card.call.official_page)}" target="_blank" rel="noopener">${escapeHtml(new URL(card.call.official_page).host)}</a>.</p>` : fictional ? `<p class="unofficial"><strong>This is a fictional example call.</strong> ${escapeHtml(card.call.organizer)} is not a real organization, and nobody can apply or receive a prize or funding here.</p>` : ""}
      <nav>${pageOrder.map((d) => `<a href="#doc-${escapeHtml(d.id)}">${escapeHtml(d.title)}</a>`).join("")}<a href="#assistant">Ask the rules desk</a></nav>
    </header>
    <main class="call-layout">
${unofficial ? assistantSection : ""}
      <div class="docs">
${sections}
      </div>
      <aside class="rulecard-files" aria-labelledby="rulecard-heading">
        <h2 id="rulecard-heading">Rulecard</h2>
        <p>${unofficial ? `This page publishes the call's rules as JSON data and a four-agent network that answers from the documents quoted here, ${escapeHtml(unofficial.differences || "leaving differences open where no document states which text governs")}. Its rules_desk agent routes each question to eligibility_officer, dates_officer or submission_officer as needed. Other sites' networks can link to it at` : "This call publishes its rules as data and a four-agent network that answers from the official text. Its rules_desk agent routes each question to eligibility_officer, dates_officer or submission_officer as needed. Other sites' agents can call it at"} ${networkUrl ? `<code>${escapeHtml(networkUrl)}</code>` : `this folder's address followed by <code>${escapeHtml(network)}</code>`}.</p>
        <ul>
          <li><a href="agent-manifest.json">agent-manifest.json</a></li>
          <li><a href="${escapeHtml(network)}.network.json">${escapeHtml(network)}.network.json</a></li>
          <li><a href="rulecard.json">rulecard.json</a></li>
        </ul>
      </aside>
${unofficial ? "" : assistantSection}
    </main>
  </body>
</html>
`;
}
