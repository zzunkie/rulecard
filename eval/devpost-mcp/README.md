# Devpost hackathons read through Devpost's MCP

This folder measures what agents receive when they read hackathons through Devpost's own MCP server, and what Rulecard Builder finds in those texts.

## Method

- The sample is the 41 hackathons that were open on Devpost in mid-November 2026, had an official rules text and were not invitation-only. The id list and the fetched texts are not in this repository.
- On 30 November 2026 we read each one through https://devpost.com/mcp, signed in with read-only scopes (`mcp:tools mcp:read`), with four tools: `get_hackathon_overview`, `get_key_dates`, `get_hackathon_rules` and `get_submission_requirements` (`login.mjs`, `fetch.mjs`).
- For each hackathon, `build_items.py` writes two documents for the builder: "Overview", which holds the structured deadline and eligibility lines as Devpost shows them, the host's description and the submission instructions, and "Official Rules", which holds the rules text the same server returns.
- Each pair was drafted in Rulecard Builder in the browser with `claude-haiku-5-5`, exactly as an organizer's documents would be (`serve.py`, `driver.js`). We then checked every deadline or eligibility difference the drafts recorded against the two texts.

A difference counts as real when someone who is eligible, or on time, under one text is not under the other.

## Results

- In 18 of the 41 hackathons, the structured deadline or eligibility differs from the rules text returned by the same server. 15 of those 18 never say which text governs. Two of the other three say the official rules prevail over the hackathon's website, and one says the Devpost schedule governs deadlines.
- Before running the builder we had confirmed 14 of these 18 by reading both texts. The builder found 12 of the 14. Of the other two, it missed a winners' announcement dated before the submission deadline, and on the second it recorded a student-eligibility difference instead of a citizenship requirement. It also found 4 more, which we then confirmed: a structured deadline of December 4 against rules that close submissions on November 29, a page that lets the sponsor's employees take part while the rules bar them, a rule that adds a country to the excluded list, and a fixed age of 18 against "the legal age of majority".
- The builder saved a draft for all 41 that passed the page's checks, 36 of them on the first save. Across the 41 drafts it recorded 48 differences in dates or eligibility, counting submission opening times and several differences in one hackathon. 38 are real, including submission windows that open hours or days apart (4 of them less than an hour apart). The other 10 say the same thing in other words, such as the list of sanctioned countries or a midnight deadline written as 12:00 AM the next day.

## Running it again

You need a Devpost account. `node login.mjs` registers a local read-only client and stores its token in `token.json`. `node fetch.mjs ids.txt` reads the hackathons listed one id per line, `python3 build_items.py ids.txt` writes `items.json`, and `python3 serve.py` serves it to the local builder (`tools/serve-local.sh`), where `driver.js` runs the drafts. Devpost's terms do not allow scripted access to its web pages, so this reads only through the MCP server Devpost provides for agents.
