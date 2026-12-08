# Rulecard format (`rulecard/0`)

A Rulecard is one JSON file, `rulecard.json`, published next to a call's page together with the call's documents. `tools/build-rulecard.mjs` turns it into the call's agent network (`<slug>_rulecard.network.json`), `agent-manifest.json` and `links.json`. The four files in `calls/` are complete examples.

Every value that comes from a document carries a `source` with the document id and a quote. `lib/rulecard-build.js` (`checkCard`) refuses a card if any quote is not in the named document word for word (a run of spaces or line breaks counts as one space), if a document id is unknown, or if a deadline's UTC offset does not match its time zone on that date.

## Top level

| Field | Meaning |
|---|---|
| `schema` | `"rulecard/0"` |
| `call` | `slug`, `title`, `organizer`, `kind` (such as `hackathon` or `grant`), `official_page`, `sample_queries`, and `unofficial` for a card made by someone other than the organizer (see below) |
| `documents` | The call's documents: `id`, `title`, `file` (relative path) and optional `rank` (higher is shown first on the call page) |
| `precedence` | Which document governs when documents differ: `stated_in` (the document that says so), `quote`, and `chosen_by_organizer` (true when no document says it and the organizer chose). `null` when nothing governs |
| `deadlines` | `id`, `label`, `at` (ISO 8601 with the UTC offset), `tz` (IANA time zone) and `source` |
| `eligibility` | See below |
| `submission` | What an entry includes: `id`, `level` (`must`, `should` or `may`), `label`, `detail` and `sources` |
| `judging`, `prizes` | Optional: criteria with weights, prizes with amount, currency and count |
| `conflicts` | Where the documents differ. See below |
| `updated_at` | When the organizer last changed the card |

## Eligibility

| Field | Meaning |
|---|---|
| `min_age`, `max_age` | Age limits on the deadline, or `null` |
| `age_of_majority` | `true` when entrants must have reached the age of majority where they live, a rule with no single number |
| `guardian_consent_under` | Entrants under this age need a parent or guardian's consent, or `null` |
| `countries` | `mode` is `all`, `all_except` or `only`. `list` holds ISO 3166-1 alpha-2 codes, `subregions_excluded` and `subregions_only` hold ISO 3166-2 codes (such as `CA-QC` or `US-CO`), `region_names` gives their names, and `also_excluded` keeps a rule the codes cannot express, such as "any other country subject to comprehensive United States sanctions" |
| `students` | `null`, or `levels` (`any`, `high_school`, `high_school_senior`, `undergraduate`, `graduate`) with optional `conditions` per level |
| `team_size` | `min` and `max` (`max` may be `null`) |
| `new_projects_only` | `true` when existing projects cannot enter |
| `excluded_groups` | Groups that cannot enter, as written in the documents |
| `sources` | A `source` per field: `age`, `guardian`, `countries`, `students`, `team_size`, `new_projects`, `excluded_groups` |

`lib/eligibility.js` evaluates these fields against an applicant's situation and returns `eligible`, `not_eligible` or `needs_check`, with the check behind each part of the verdict.

## Conflicts

Each conflict lists the documents that disagree on one rule:

- `item` names the rule, and `field` is the part of the card it affects (`deadlines`, `eligibility` or `submission`).
- `between` holds one `{doc, quote}` per document.
- `status` is `resolved` when a document's precedence clause or the organizer settles it, with `resolution` saying which text applies. The card's values then follow that text.
- `status` is `open` when nothing settles it. For eligibility, `readings` gives each document's version as a partial set of eligibility fields (`set`). The desk evaluates every reading and answers `needs_check` when they lead to different verdicts, quoting each document.

## Unofficial cards

Anyone can make a Rulecard for a call from its public documents, as `calls/agenticweb/` does for the Open Agentic Web Challenge. `call.unofficial` then holds `publisher`, `note`, `read_at` and `sources` (each document's id, title and URL). The call page says who made it and links each source, the agents say the card was not made by the organizer, and every conflict is settled only by a precedence clause in the documents, never by a choice made for the organizer.

## Published files

`tools/build-rulecard.mjs calls/<slug>` writes, next to `rulecard.json`:

- `<slug>_rulecard.network.json`: a four-agent Neuro SAN network. `rules_desk` routes questions to `eligibility_officer`, `dates_officer` and `submission_officer`, and each officer gets its part of the card plus the full documents.
- `agent-manifest.json`: the spec's manifest, with the card also inlined under `rulecard.data`, so other origins can read it from the file that the spec says to serve with CORS.
- `links.json`.

Rulecard Builder produces the same files in the browser and offers them as one zip.
