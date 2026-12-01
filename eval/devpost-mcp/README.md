# Devpost hackathons read through Devpost's MCP

What agents get when they read a hackathon through Devpost's own MCP server, and what Rulecard Builder finds in it.

## Method

- The hackathons are the 41 that were open on Devpost in mid-November 2026, had an official rules text and were not invitation-only. We do not publish their names or ids.
- On 30 November 2026 we read each one through https://devpost.com/mcp, signed in with read-only scopes (`mcp:tools mcp:read`), with four tools: `get_hackathon_overview`, `get_key_dates`, `get_hackathon_rules` and `get_submission_requirements` (`login.mjs`, `fetch.mjs`).
- For each hackathon, `build_items.py` writes two documents for the builder: "Overview", which holds the structured deadline and eligibility lines as Devpost shows them, the host's description and the submission instructions, and "Official Rules", which holds the rules text the same server returns.
- Each pair was drafted in Rulecard Builder in the browser with `claude-haiku-5-5`, exactly as an organizer's documents would be (`serve.py`, `driver.js`). We then checked every deadline or eligibility difference the drafts recorded against the two texts.

A difference counts as real when someone who is eligible, or on time, under one text is not under the other.

## Results

- In 18 of the 41 hackathons, the structured deadline or eligibility differs from the rules text that the same server returns. 13 of those 18 never say which one governs.
- Before running the builder we had confirmed 14 of these 18 by reading both texts. The builder found 12 of the 14. It missed a winners' announcement dated before the submission deadline, and a citizenship requirement under a structured field that says "All countries/territories" (there it recorded a different eligibility difference). It also found the other 4, which we then confirmed: a structured deadline of December 4 against rules and instructions that close submissions on November 29, a page that lets the sponsor's employees take part while the rules bar them, a rule that adds a country to the excluded list, and a fixed age of 18 against "the legal age of majority".
- The builder saved a draft for all 41 that passed the page's checks, 36 of them on the first save. Across the 41 drafts it recorded 48 deadline or eligibility differences. 38 are real, including submission windows that open hours or days apart; four of these are opening times less than an hour apart. The other 10 say the same thing in other words, mostly the list of sanctioned countries, or a midnight deadline written as 12:00 AM the next day.

## Running it again

You need a Devpost account. `node login.mjs` registers a local read-only client and stores the token in `token.json` (never printed). `node fetch.mjs ids.txt` reads the hackathons listed one id per line, `python3 build_items.py ids.txt` writes `items.json`, and `python3 serve.py` serves it to the local builder (`tools/serve-local.sh`), where `driver.js` runs the drafts. Devpost's terms do not allow scripted access to its web pages, so this uses only the MCP server Devpost provides for agents.
