# Rulecard

Calls for entries, such as hackathons, grants and challenges, publish their rules on several pages, usually an overview, the official rules and an FAQ. These pages often disagree, and applicants now ask agents to read them. On 30 November 2026 we read 41 Devpost hackathons through Devpost's own MCP server: in 18 of them the deadline or eligibility in the structured fields differs from the official rules text returned by the same server, and 15 of those 18 never say which text governs. Run on all 41, Rulecard Builder found the disagreement in 16 of those 18 (`eval/devpost-mcp/`).

A Rulecard is a call's rules published as open data next to the call page, with an agent that answers from the official text. It follows the Worldwide Agentic Web MVP specification used by the Open Agentic Web Challenge. Each site publishes `agent-manifest.json`, a Neuro SAN agent network in JSON and `links.json` as static files, and the browser runtime runs the network on the site's default router or on the visitor's own key.

Live sites: [Rulecard Desk](https://rulecard-desk.vercel.app/), [Rulecard Builder](https://rulecard-builder.vercel.app/), [Interop Lab](https://rulecard-lab.vercel.app/), unofficial Rulecards for the [Open Agentic Web Challenge](https://rulecard-agenticweb.vercel.app/), [HackOut! 2027](https://rulecard-hackout.vercel.app/) and the [Teens in AI Global Challenge 2027](https://rulecard-teensinai.vercel.app/), and the example calls [Harborline](https://rulecard-harborline.vercel.app/), [Northfield](https://rulecard-northfield.vercel.app/), [Riverton](https://rulecard-riverton.vercel.app/) and [Lantern](https://rulecard-lantern.vercel.app/), each on its own origin. [Fernhill](https://rulecard-fernhill.vercel.app/) is a fifth fictional call whose Rulecard files come unchanged from Rulecard Builder's zip download (`eval/fernhill/`).

This repository builds three sites, seven call sites and six fixture sites for the lab:

- Rulecard Builder (`builder/`) is for organizers. Paste the documents; the assistant drafts the Rulecard and lists every place where the documents disagree, quoting both. The page checks every quote word for word against the documents before it accepts the draft. The organizer decides which text applies, which sets the published value, and downloads a zip of static files ready to host.
- Rulecard Desk (`desk/`) is for applicants. It compares calls in one table with eligibility, deadlines in your time zone and what to submit, quoting the sentence each value comes from. The desk's assistant reads your situation from the form and asks each call's Rulecard after you approve. The desk lists four calls (`desk_calls` in `sites.json`), so one question can reach each of them within the runtime's limit of four third-party calls. A call added by its Rulecard URL, such as Lantern, Northfield, Riverton or Fernhill, joins both the table and the chat.
- Interop Lab (`lab/`) shows the browser runtime stopping an invalid network, a composition cycle across three sites, an over-budget request and a denied origin.
- `calls/agenticweb/` is an unofficial Rulecard for the Open Agentic Web Challenge, built from three Devpost texts read through Devpost's MCP server on 7 December 2026: the overview (including "What to Submit"), the 24 November office hour Q&A update and an excerpt of the Official Rules. For example, the overview says the demo video "must include the Entrant explaining the Project (not AI generated)", the Official Rules say "should", and the Q&A says "A voiceover tool is fine"; section 11 of the Official Rules settles this and the other four differences in the card. The page notes that an entrant made it and that Cognizant did not publish or review it.
- `calls/hackout/` and `calls/teensinai/` are unofficial Rulecards for two hackathons open on Devpost, built the same way on 8 December 2026 from each one's overview and rules. Neither says which text governs, so their differences stay open: HackOut! 2027's overview shows submissions opening on November 3 while its rules open them on January 1, and lists Brazil and Quebec as excluded while its rules exclude only sanctioned places and anyone for whom participation would be unlawful; Teens in AI's overview says "Ages 13+ only" while its rules restrict entry to "individuals under 18 years of age", and its rules list a working demo link among the required materials while its overview's submission list does not.
- The other calls in `calls/` are four fictional calls, each served from its own origin, with the kinds of disagreement we measured.

## Run it locally

Requires Node.js 20 or later. No install step.

```sh
npm test                          # eligibility answer key, time zones, drafts
node tools/assemble.mjs local     # builds dist/local from sites.json
tools/serve-local.sh              # serves each site on its own port
```

Then open the desk at http://127.0.0.1:8100/, the builder at http://127.0.0.1:8105/ and the lab at http://127.0.0.1:8106/. The example calls are on ports 8101 to 8104, the unofficial Rulecards on 8114 (Open Agentic Web Challenge), 8115 (HackOut! 2027) and 8116 (Teens in AI) and the lab fixtures on 8107 to 8112. Each site's manifest points `llm_router` (`publisher_funded: true`, spec section 4) at Rulecard's model router (`router/`), which answers on Claude Haiku 5.5 for visitors on the live sites who have not set their own key or model account. For local model calls, either start `node tools/serve-router.mjs` (port 8113) with `ANTHROPIC_API_KEY` set, or open "AI model settings" in the page to connect Otari or OpenRouter, or to paste a key from any supported provider. Without a model connection, the desk's table, the saved drafts in `builder/recorded/` and the recorded runs in the desk and the lab still work.

To deploy your own copy, add an environment to `sites.json`, then run `node tools/assemble.mjs <env>` and `node tools/deploy.mjs <env>` (Vercel, one project per site). Deploy `router/` as its own Vercel project with `ANTHROPIC_API_KEY` set, put its `/api/v1` URL in the environment's `router` field in `sites.json`, and list your sites' origins in `SITE_ORIGINS` in `router/lib/router.js`. Omit `router` in `sites.json` to keep the starter repository's BYOK router, where visitors use their own key.

## How it is built

- `lib/eligibility.js` decides eligibility in code from `rulecard.json` and the visitor's situation. Where the organizer's documents disagree and none governs, it evaluates each reading and returns `needs_check` when the verdicts differ.
- `callsite/` holds each call page's script and its one site action, `check_quote`, which checks a sentence the agent wants to quote against the call's published documents word for word. Partner sites such as the desk reach the same read through the call site's action bridge (`bridge/bridge-actions.js`), so a Rulecard checks its quotes wherever it runs.
- `lib/time.js` converts deadlines into the visitor's time zone and checks that each stated offset matches its zone.
- `lib/draft.js` defines the draft the builder's assistant saves and checks its quotes, time zones and country codes.
- `lib/rulecard-build.js` builds a Rulecard's agent network and manifest, and refuses a card whose quotes are not in its documents. `tools/assemble.mjs` runs the starter repository's `build_network.mjs` on every site, the Rulecards included.
- `router/` translates the runtime's OpenAI-style chat completion requests into Anthropic SDK streams on Claude Haiku 5.5, keeping thinking blocks across tool calls. It accepts only the ten origins in `SITE_ORIGINS` and rate-limits requests per visitor IP and in total. A Rulecard downloaded from the builder keeps the starter repository's BYOK router.
- `runtime/`, `scripts/` and `templates/` are copied unchanged from the spec's starter repository (see `UPSTREAM.md`).

## License

Apache License 2.0.
