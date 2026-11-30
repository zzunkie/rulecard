# Drafting check (2026-11-30)

`node tools/eval-drafter.mjs prompts` gives a model what the builder's runtime would (the
expanded instructions, the two website tools and the get_documents result) and asks for
the website_save_draft arguments. `score` checks each answer with the page's own checks,
compares the differences found with the hand-made cards, and evaluates the four example
applicants on the card made from the draft, with no organizer choice.

Model: GPT-6.1 Sol through `codex exec`, one run per call.

| Run | Call | Page checks | Differences expected / found | Example applicants |
|---|---|---|---|---|
| 1 | Harborline | pass | 3 / 12 (9 were rules stated in one document only) | 4 of 4 |
| 1 | Northfield | pass | 1 / 3 | 4 of 4 |
| 1 | Riverton | 2 problems: the fictional "State of Riverton" has no ISO code | 2 / 2 | not scored |
| 1 | Lantern | no answer after 20 minutes | | |
| 2 | Harborline | pass | 3 / 3 | 4 of 4 |
| 2 | Northfield | pass | 1 / 3 (age and student status split in two, plus "two-page" against "no more than two pages") | 4 of 4 |
| 2 | Riverton | pass | 2 / 2 | 4 of 4 |
| 2 | Lantern | pass | 0 / 0 | 4 of 4 |

Changes between runs: the instructions now define a difference ("two documents giving
different values for the same rule"; a rule only one document mentions is not one), and
Riverton's residence rule names Colorado (US-CO) instead of a fictional state.
