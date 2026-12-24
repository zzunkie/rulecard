# Rulecard

Calls for entries, such as hackathons, grants and challenges, publish their rules on several pages, usually an overview, the official rules and an FAQ. These pages often disagree, and applicants now ask agents to read them. On 30 November 2026 we read 41 Devpost hackathons through Devpost's own MCP server: in 18 of them the deadline or eligibility in the structured fields differs from the official rules text returned by the same server, and 15 of those 18 never say which text governs. Run on all 41, Rulecard Builder found the disagreement in 16 of those 18 (`eval/devpost-mcp/`).

A Rulecard is a call's rules published as open data next to the call page, with an agent that answers from the official text. It follows the Worldwide Agentic Web MVP specification used by the Open Agentic Web Challenge. Each site publishes `agent-manifest.json`, a Neuro SAN agent network in JSON and `links.json` as static files, and the browser runtime runs the network on the visitor's own key or model account, or on the site's fallback router.

Live sites: [Rulecard Desk](https://rulecard-desk.vercel.app/), [Rulecard Builder](https://rulecard-builder.vercel.app/), [Interop Lab](https://rulecard-lab.vercel.app/), and unofficial Rulecards for the [Open Agentic Web Challenge](https://rulecard-agenticweb.vercel.app/), [HackOut! 2027](https://rulecard-hackout.vercel.app/) and the [Teens in AI Global Challenge 2027](https://rulecard-teensinai.vercel.app/). Fictional example calls run at [Harborline](https://rulecard-harborline.vercel.app/), [Northfield](https://rulecard-northfield.vercel.app/), [Riverton](https://rulecard-riverton.vercel.app/) and [Lantern](https://rulecard-lantern.vercel.app/), each on its own origin, and [Fernhill](https://rulecard-fernhill.vercel.app/) is a fictional grant hosted from the files Rulecard Builder exports (`eval/fernhill/`).

This repository builds three app sites, seven Rulecard call sites and six failure-fixture sites for the lab:

- Rulecard Builder (`builder/`) is for organizers. Paste the documents; the assistant drafts the Rulecard and lists every place where the documents disagree, quoting both. The page checks every quote word for word against the documents before it accepts the draft. The organizer decides which text applies, which sets the published value, and downloads a zip of static files ready to host.
- Rulecard Desk (`desk/`) is for applicants. It compares calls in one table with eligibility, deadlines in your time zone and what to submit, quoting the sentence each value comes from. The desk's assistant reads your situation from the form and asks each call's Rulecard after you approve. The desk lists four default calls (`desk_calls` in `sites.json`), so one query can reach all four within the reference runtime's per-query limit of four third-party calls. A call added by its Rulecard URL, such as Lantern, Northfield, Riverton or Fernhill, joins both the table and the chat.
- Interop Lab (`lab/`) shows the browser runtime stopping an invalid network, a composition cycle across three sites, an over-budget request and a denied origin.
- `calls/agenticweb/` is an unofficial Rulecard for the Open Agentic Web Challenge, built from three Devpost texts read through Devpost's MCP server on 7 December 2026: the overview (including "What to Submit"), the 24 November office hour Q&A update and an excerpt of the Official Rules. For example, the overview says the demo video "must include the Entrant explaining the Project (not AI generated)", the Official Rules say "should", and the Q&A says "A voiceover tool is fine"; section 11 of the Official Rules settles this and the other four differences in the card. The page notes that an entrant made it and that Cognizant did not publish or review it.
- `calls/hackout/` and `calls/teensinai/` are unofficial Rulecards for two live Devpost hackathons, built the same way on 8 December 2026 from each call's public overview and rules; each page notes that an entrant built it and that its organizer did not publish or review it. Neither states which text governs, so differences stay open: the date line on HackOut! 2027's overview lists submissions opening on November 3 while its schedule and rules open them on January 1, and Teens in AI's overview and rules differ on the upper age limit ("Ages 13+ only" against "under 18 years of age") and on whether a working demo link is required.
- The other calls in `calls/` are four fictional calls, each served from its own origin, with the kinds of disagreement we measured.

## Run it locally

Requires Node.js 20 or later. No install step.

```sh
npm test                          # eligibility answer key, time zones, drafts
node tools/assemble.mjs local     # builds dist/local from sites.json
tools/serve-local.sh              # serves each site on its own port
```

Then open the desk at http://127.0.0.1:8100/, the builder at http://127.0.0.1:8105/ and the lab at http://127.0.0.1:8106/. The example calls are on ports 8101 to 8104, the unofficial Rulecards on 8114 (Open Agentic Web Challenge), 8115 (HackOut! 2027) and 8116 (Teens in AI) and the lab fixtures on 8107 to 8112. For local model calls, open "AI model settings" on any page to connect Otari or OpenRouter or paste an API key from a supported provider, or start `node tools/serve-router.mjs` (port 8113) with `ANTHROPIC_API_KEY` set. On the live sites, each manifest's `llm_router` (`publisher_funded: true`, spec section 4) falls back to `router/` on Claude Haiku 5.5 only when a visitor has not set a key or model account. Without any model connection, the desk's table, the saved drafts in `builder/recorded/` and the recorded runs on the desk, the lab and the Open Agentic Web Challenge card still work.

To deploy your own copy, add an environment to `sites.json`, then run `node tools/assemble.mjs <env>` and `node tools/deploy.mjs <env>` (Vercel, one project per site). Deploy `router/` as its own Vercel project with `ANTHROPIC_API_KEY` set, put its `/api/v1` URL in the environment's `router` field in `sites.json`, and list your sites' origins in `SITE_ORIGINS` in `router/lib/router.js`. Omit `router` in `sites.json` to keep the starter repository's BYOK router, where visitors use their own key.

## How it is built

- `lib/eligibility.js` decides eligibility in code from `rulecard.json` and the visitor's situation. Where the organizer's documents disagree and none governs, it evaluates each reading and returns `needs_check` when the verdicts differ. When a call requires the age of majority where the entrant lives, `lib/majority.js` looks it up from Wikipedia's age-of-majority list, including regional ages where the age varies within a country, and the desk asks the applicant to check only when the age stays unclear.
- `callsite/` holds each call page's script and its read action, `check_quote`, which checks a sentence an agent wants to quote word for word against the call's published documents. When a caller site such as the desk runs a peer Rulecard in the browser, that peer network calls `check_quote` through the call site's static action bridge (`bridge/bridge-actions.js`), loaded in a frame on the call site's origin.
- `lib/time.js` converts deadlines into the visitor's time zone and checks that each stated offset matches its zone.
- `lib/draft.js` defines the draft the builder's assistant saves and checks its quotes, time zones and country codes.
- `lib/rulecard-build.js` builds a Rulecard's agent network and manifest, and refuses a card whose quotes are not in its documents. `tools/assemble.mjs` runs the starter repository's `build_network.mjs` on every site, the Rulecards included.
- `router/` translates the runtime's OpenAI-style chat completion requests into Anthropic SDK streams on Claude Haiku 5.5, keeping thinking blocks across tool calls. It accepts only the ten origins in `SITE_ORIGINS` and rate-limits requests per visitor IP and in total. When the allowance is used up or the model fails, it answers with a plain-text message for the visitor, and the desk and the call pages add what they can work out from the Rulecards without a model. A Rulecard downloaded from the builder keeps the starter repository's BYOK router.
- `runtime/`, `scripts/` and `templates/` are copied unchanged from the spec's starter repository (see `UPSTREAM.md`).

## License

Apache License 2.0 (`LICENSE`), except the copied rule documents. The Devpost texts in `calls/agenticweb/docs/`, `calls/hackout/docs/` and `calls/teensinai/docs/`, and the passages quoted from them elsewhere in this repository, belong to their organizers and are not licensed under Apache 2.0.
