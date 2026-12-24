// Who the desk credits for a card added by URL, the fictional label on example calls, and
// what the router and the pages say when the model cannot answer.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { callPage } from "../lib/call-page.js";
import { buildBundle } from "../lib/rulecard-build.js";
import { deskHocon } from "../desk/network.mjs";
import { AssistantMount as CallSite } from "../callsite/site.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const text = (path) => readFileSync(join(root, path), "utf8");
const load = (path) => JSON.parse(text(path));
const docsOf = (dir, card) => Object.fromEntries(card.documents.map((d) => [d.id, text(`${dir}/${d.file}`)]));

// The desk imports ./lib, which only an assembled site has, and the router imports the
// Anthropic SDK, which this repository does not install. A temporary folder gives the desk
// its lib and the router a stand-in SDK that makes no network call.
const temp = mkdtempSync(join(tmpdir(), "rulecard-redteam-"));
after(() => rmSync(temp, { recursive: true, force: true }));
writeFileSync(join(temp, "package.json"), '{"type":"module"}');
cpSync(join(root, "desk"), join(temp, "desk"), { recursive: true });
cpSync(join(root, "lib"), join(temp, "desk", "lib"), { recursive: true });
cpSync(join(root, "router", "lib", "router.js"), join(temp, "router.js"));
const sdk = join(temp, "node_modules", "@anthropic-ai", "sdk");
mkdirSync(sdk, { recursive: true });
writeFileSync(join(sdk, "package.json"), '{"name":"@anthropic-ai/sdk","type":"module","exports":"./index.js"}');
writeFileSync(join(sdk, "index.js"), `
class APIError extends Error { constructor(status, message) { super(message); this.status = status; } }
class BadRequestError extends APIError {}
class RateLimitError extends APIError {}
class APIUserAbortError extends APIError {}
export default class Anthropic {
  static APIError = APIError;
  static BadRequestError = BadRequestError;
  static RateLimitError = RateLimitError;
  static APIUserAbortError = APIUserAbortError;
  constructor() { throw new Error("Could not resolve authentication method."); }
}
`);
const { Desk } = await import(pathToFileURL(join(temp, "desk", "desk.js")).href);
const { registerActions } = await import(pathToFileURL(join(temp, "desk", "site-actions.js")).href);
const { Router } = await import(pathToFileURL(join(temp, "router.js")).href);
const { default: Anthropic } = await import(pathToFileURL(join(sdk, "index.js")).href);

// --- 1. A card added by URL is never the organizer's ---------------------------------

const callAt = (host, { listed = false, official = `https://${host}/`, ...call } = {}) => ({
  url: `https://${host}/x_rulecard`,
  status: "ready",
  listed,
  data: { official, card: { call: { title: "Big Prize", organizer: "Famous Foundation", ...call }, documents: [], deadlines: [] } },
});

test("a card added by URL is not the organizer's, even when it names its own site as official", () => {
  const pub = Desk.publisher(callAt("impostor.example"));
  assert.equal(pub.kind, "unconfirmed");
  assert.match(pub.by, /impostor\.example, which is not confirmed as the organizer/);
  assert.match(pub.line, /^Published at impostor\.example/);
  assert.match(pub.line, /\(not confirmed\)$/);
});

test("a listed call is the organizer's only on its official page's site", () => {
  assert.equal(Desk.publisher(callAt("call.example", { listed: true })).kind, "organizer");
  assert.equal(Desk.publisher(callAt("call.example", { listed: true, official: "https://other.example/" })).kind, "unconfirmed");
});

test("an added card keeps its own unofficial or fictional label, credited to its site", () => {
  const unofficial = Desk.publisher(callAt("cards.example", { unofficial: { publisher: "Famous Foundation staff" } }));
  assert.equal(unofficial.kind, "unofficial");
  assert.match(unofficial.by, /cards\.example/);
  assert.doesNotMatch(unofficial.by, /Famous Foundation staff/);
  const fictional = Desk.publisher(callAt("cards.example", { fictional: true }));
  assert.equal(fictional.kind, "fictional");
  assert.doesNotMatch(fictional.by, /Rulecard project/);
});

test("the desk's agent is told that an added card's organizer is not confirmed", () => {
  const actions = {};
  registerActions({ register: (action) => { actions[action.name] = action; } });
  const before = Desk.calls;
  Desk.calls = [callAt("impostor.example")];
  try {
    const [call] = actions.get_calls.execute().calls;
    assert.match(call.rulecard_by, /not confirmed as the organizer/);
  } finally {
    Desk.calls = before;
  }
  assert.match(deskHocon([]), /not confirmed as the organizer[^\n]*never call its answer official/);
});

// --- 2. Fernhill says it is fictional -------------------------------------------------

const FERNHILL = "eval/fernhill/published";
const fernhill = load(`${FERNHILL}/rulecard.json`);

test("Fernhill's card, manifest and agent network carry the fictional flag", () => {
  assert.equal(fernhill.call.fictional, true);
  assert.equal(load(`${FERNHILL}/agent-manifest.json`).rulecard.data.call.fictional, true);
  const sources = load(`${FERNHILL}/fernhill_rulecard.network.json`).commondefs.replacement_strings;
  for (const name of ["eligibility_sources", "dates_sources", "submission_sources"]) assert.match(sources[name], /"fictional":true/);
});

test("Fernhill's page says it is a fictional example in its title, above its name and in a sentence", () => {
  const page = text(`${FERNHILL}/index.html`);
  assert.match(page, /<title>[^<]*\(fictional example\)<\/title>/);
  assert.match(page, /<p class="kicker">Fictional example call · Fernhill Foundation<\/p>/);
  assert.ok(page.indexOf("This is a fictional example call.") < page.indexOf("<main"));
  assert.match(page, /Fernhill Foundation is not a real organization/);
});

test("Fernhill's published files are what the current code writes", () => {
  const docs = docsOf(FERNHILL, fernhill);
  const bundle = buildBundle(fernhill, docs, { quoteCheck: true });
  assert.equal(text(`${FERNHILL}/index.html`), callPage(fernhill, { docs, network: bundle.name }));
  assert.deepEqual(load(`${FERNHILL}/agent-manifest.json`), bundle.manifest);
  assert.deepEqual(load(`${FERNHILL}/${bundle.name}.network.json`), bundle.network);
  assert.equal(text(`${FERNHILL}/site.js`), text("callsite/site.js"));
});

test("a call that is not fictional gets no fictional label", () => {
  const real = structuredClone(fernhill);
  delete real.call.fictional;
  assert.doesNotMatch(callPage(real, { docs: docsOf(FERNHILL, real), network: "x_rulecard" }), /fictional/i);
  const unofficial = load("calls/agenticweb/rulecard.json");
  const page = callPage(unofficial, { docs: docsOf("calls/agenticweb", unofficial), network: "x_rulecard" });
  assert.doesNotMatch(page, /This is a fictional example call/);
});

// --- 3. The free model path fails with a message, and the page still helps ------------

const ORIGIN = "https://rulecard-desk.vercel.app";
const QUESTION = { messages: [{ role: "user", content: "Can I enter?" }] };
const failing = (error) => ({ messages: { stream: () => ({ on() {}, [Symbol.asyncIterator]: () => ({ next: async () => { throw error; } }) }) } });
const ask = async (client, body = QUESTION) => {
  const request = new Request("https://router.example/api/v1/chat/completions", { method: "POST", headers: { Origin: ORIGIN }, body: JSON.stringify(body) });
  const response = await new Router({ client, origins: [ORIGIN] }).post(request);
  // The runtime shows the body as written only when it is plain text the page may read.
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  assert.match(response.headers.get("Content-Type"), /^text\/plain/);
  return { status: response.status, message: await response.text() };
};

test("a used-up allowance gives 402 and points to the visitor's own key", async () => {
  for (const error of [
    new Anthropic.BadRequestError(400, "Your credit balance is too low to access the Anthropic API."),
    new Anthropic.BadRequestError(400, "You have reached your specified API usage limits."),
    new Anthropic.APIError(402, "Payment required"),
  ]) {
    const { status, message } = await ask(failing(error));
    assert.equal(status, 402);
    assert.match(message, /free AI allowance is used up\. To keep asking, add your own API key/);
  }
});

test("a request that is too long or malformed is not reported as a used-up allowance", async () => {
  const long = await ask(failing(new Anthropic.BadRequestError(400, "input length and `max_tokens` exceed context limit")));
  assert.equal(long.status, 413);
  assert.doesNotMatch(long.message, /allowance/);
  assert.equal((await ask(failing(new Error("not reached")), { messages: [null] })).status, 400);
});

test("a missing or expired site key gives 503, and an unexpected error 502, never 500", async () => {
  const expired = await ask(failing(new Anthropic.APIError(401, "invalid x-api-key")));
  assert.equal(expired.status, 503);
  assert.match(expired.message, /add your own API key/);
  assert.doesNotMatch(expired.message, /try again/i);
  assert.equal((await ask(undefined)).status, 503); // the stand-in SDK's constructor throws
  const unexpected = await ask({ messages: { stream: () => { throw new TypeError("boom"); } } });
  assert.equal(unexpected.status, 502);
  assert.doesNotMatch(unexpected.message, /boom/);
});

test("without a model, the desk gives the table's verdicts and a call page gives its card", (t) => {
  const listed = ["agenticweb", "hackout", "teensinai", "harborline"].map((slug) => {
    const card = load(`calls/${slug}/rulecard.json`);
    return { url: `https://rulecard-${slug}.vercel.app/${slug}_rulecard`, status: "ready", listed: true, data: { card, official: card.call.official_page } };
  });
  const rows = Desk.withoutModel(listed, load("desk/examples.json").P6, "2027-01-12T03:00:00+09:00");
  assert.deepEqual(rows.map((r) => r.verdict), ["No", "No", "Needs check", "Yes"]);

  const lines = CallSite.cardLines(load("calls/harborline/rulecard.json"));
  assert.ok(lines.some((line) => /February 1, 2027.*5:00\sPM/.test(line)));

  // Only a turn whose last model call failed gets the fallback.
  const before = globalThis.document;
  globalThis.document = { querySelector: () => null };
  t.after(() => { globalThis.document = before; });
  const trace = new EventTarget();
  CallSite.answerWithoutModel(trace);
  const end = (status) => trace.dispatchEvent(new CustomEvent("event", { detail: { kind: "model_call", phase: "end", status } }));
  end("error");
  assert.equal(CallSite.modelFailed, true);
  end("ok");
  assert.equal(CallSite.modelFailed, false);
});
