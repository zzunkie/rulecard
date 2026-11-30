# Rulecard

Calls for entries (hackathons, grants, challenges) publish their rules in several places: an overview page, official rules, an FAQ. These often disagree. In November 2026 we compared the overview and official rules of 41 hackathons open on Devpost: in 14 of them the deadline or eligibility on the overview differs from the official rules, and 13 of those 14 never say which document wins.

A Rulecard is a call's rules published as open data next to the call page, with an agent that answers from the official text. It follows the Open Agentic Web MVP spec: an `agent-manifest.json`, a Neuro SAN agent network in JSON and a `links.json`, all static files that run in the visitor's browser on the visitor's own model.

Live sites: [Rulecard Desk](https://rulecard-desk.vercel.app/), [Rulecard Builder](https://rulecard-builder.vercel.app/), [Interop Lab](https://rulecard-lab.vercel.app/), and the example calls [Harborline](https://rulecard-harborline.vercel.app/), [Northfield](https://rulecard-northfield.vercel.app/), [Riverton](https://rulecard-riverton.vercel.app/) and [Lantern](https://rulecard-lantern.vercel.app/), each on its own origin.

This repository holds three sites and four example calls:

- Rulecard Builder (`builder/`) is for organizers. Paste the documents; the assistant drafts the Rulecard and lists every place where the documents disagree, quoting both. The page checks every quote word for word against the documents before it accepts the draft. The organizer decides which text applies, then downloads the files.
- Rulecard Desk (`desk/`) is for applicants. One table for every call you are considering: whether you can enter, when it closes in your time zone, and what to submit, each with the official sentence it comes from. Your situation stays in your browser. For other questions, the desk's assistant asks each call's Rulecard after you agree.
- Interop Lab (`lab/`) shows the browser runtime stopping an invalid network, a composition cycle across three sites, an over-budget request and a denied origin.
- The example calls (`calls/`) are four fictional calls, each served from its own origin, with the kinds of disagreement we measured.

## Run it locally

Requires Node.js 20 or later. No install step.

```sh
npm test                          # eligibility answer key, time zones, drafts
node tools/assemble.mjs local     # builds dist/local from sites.json
tools/serve-local.sh              # serves each site on its own port
```

Then open the desk at http://127.0.0.1:8100/, the builder at http://127.0.0.1:8105/ and the lab at http://127.0.0.1:8106/. The example calls are on ports 8101 to 8104. The table in the desk needs no AI key; the assistants need a key from any provider the runtime supports, or a free OpenRouter connection, set in "AI model settings". Without a key you can still load each example in the builder with the draft the assistant saved for it (`builder/recorded/`), read an answer the desk's assistant gave on the live sites, and see the result of each lab check.

To deploy your own copy, add an environment to `sites.json`, then run `node tools/assemble.mjs <env>` and `node tools/deploy.mjs <env>` (Vercel, one project per site).

## How it is built

- `lib/eligibility.js` decides eligibility in code from `rulecard.json` and the visitor's situation. Where the organizer's documents disagree and none governs, it evaluates each reading and answers "Check with the organizer" when they differ.
- `lib/time.js` converts deadlines between time zones; the model never does this.
- `lib/draft.js` defines what the builder's assistant saves and checks it: quotes, time zones, country codes.
- `lib/rulecard-build.js` builds a Rulecard's agent network and manifest, and refuses a card whose quotes are not in its documents.
- `runtime/`, `scripts/` and `templates/` are copied unchanged from the spec's starter repository (see `UPSTREAM.md`).

## License

Apache License 2.0.
