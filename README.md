# Rulecard

Calls for entries, such as hackathons, grants and challenges, publish their rules on several pages, usually an overview, the official rules and an FAQ. These pages often disagree, and applicants now ask agents to read them. On 30 November 2026 we read 41 Devpost hackathons through Devpost's own MCP server: in 18 of them the deadline or eligibility in the structured fields differs from the official rules text returned by the same server, and 15 of those 18 never say which text governs. Run on all 41, Rulecard Builder found the disagreement in 16 of those 18 (`eval/devpost-mcp/`).

A Rulecard is a call's rules published as open data next to the call page, with an agent that answers from the official text. It follows the Worldwide Agentic Web MVP specification used by the Open Agentic Web Challenge. Each site publishes `agent-manifest.json`, a Neuro SAN agent network in JSON and `links.json` as static files, and the browser runtime runs the network on the site's default router or on the visitor's own key.

Live sites: [Rulecard Desk](https://rulecard-desk.vercel.app/), [Rulecard Builder](https://rulecard-builder.vercel.app/), [Interop Lab](https://rulecard-lab.vercel.app/), and the example calls [Harborline](https://rulecard-harborline.vercel.app/), [Northfield](https://rulecard-northfield.vercel.app/), [Riverton](https://rulecard-riverton.vercel.app/) and [Lantern](https://rulecard-lantern.vercel.app/), each on its own origin. [Fernhill](https://rulecard-fernhill.vercel.app/) is a fifth fictional call whose Rulecard files come unchanged from Rulecard Builder's zip download (`eval/fernhill/`).

This repository builds three sites, four example call sites and six fixture sites for the lab:

- Rulecard Builder (`builder/`) is for organizers. Paste the documents; the assistant drafts the Rulecard and lists every place where the documents disagree, quoting both. The page checks every quote word for word against the documents before it accepts the draft. The organizer decides which text applies, which sets the published value, and downloads a zip of static files ready to host.
- Rulecard Desk (`desk/`) is for applicants. It compares calls in one table with eligibility, deadlines in your time zone and what to submit, quoting the sentence each value comes from. The desk's assistant reads your situation from the form and asks each call's Rulecard after you approve. A call added by its Rulecard URL joins both the table and the chat.
- Interop Lab (`lab/`) shows the browser runtime stopping an invalid network, a composition cycle across three sites, an over-budget request and a denied origin.
- The example calls (`calls/`) are four fictional calls, each served from its own origin, with the kinds of disagreement we measured.

## Run it locally

Requires Node.js 20 or later. No install step.

```sh
npm test                          # eligibility answer key, time zones, drafts
node tools/assemble.mjs local     # builds dist/local from sites.json
tools/serve-local.sh              # serves each site on its own port
```

Then open the desk at http://127.0.0.1:8100/, the builder at http://127.0.0.1:8105/ and the lab at http://127.0.0.1:8106/. The example calls are on ports 8101 to 8104 and the lab fixtures on 8107 to 8112. The sites' assistants run on Claude Haiku 5.5 through Rulecard's model router (`router/`), which each site's manifest declares as a publisher-funded default router (spec section 4, "Default inference"), so visitors need no AI key. To run it locally, start `node tools/serve-router.mjs` (port 8113) with `ANTHROPIC_API_KEY` set. Without the router, the desk's table, each example's saved draft in the builder (`builder/recorded/`), the recorded desk answer and the recorded lab results still work, and "AI model settings" connects Otari or a free OpenRouter account or takes a key from any provider the runtime supports.

To deploy your own copy, add an environment to `sites.json`, then run `node tools/assemble.mjs <env>` and `node tools/deploy.mjs <env>` (Vercel, one project per site). The router deploys from `router/` as its own Vercel project with `ANTHROPIC_API_KEY` set; put its address in the environment's `router` and its sites' origins in `router/lib/router.js`. Leave `router` out to keep the default router, which needs a visitor key.

## How it is built

- `lib/eligibility.js` decides eligibility in code from `rulecard.json` and the visitor's situation. Where the organizer's documents disagree and none governs, it evaluates each reading and returns `needs_check` when the verdicts differ.
- `lib/time.js` converts deadlines into the visitor's time zone and checks that each stated offset matches its zone.
- `lib/draft.js` defines the draft the builder's assistant saves and checks its quotes, time zones and country codes.
- `lib/rulecard-build.js` builds a Rulecard's agent network and manifest, and refuses a card whose quotes are not in its documents. `tools/assemble.mjs` runs the starter repository's `build_network.mjs` on every site, the Rulecards included.
- `router/` is the model router. It takes the runtime's OpenAI-style chat completions from Rulecard's own sites, calls Claude Haiku 5.5 through the Anthropic SDK and streams the answer back in the same format, passing the model's thinking back with tool results. It answers only the listed origins, limits requests per visitor and runs under a monthly spending limit. A Rulecard downloaded from the builder keeps the default router.
- `runtime/`, `scripts/` and `templates/` are copied unchanged from the spec's starter repository (see `UPSTREAM.md`).

## License

Apache License 2.0.
