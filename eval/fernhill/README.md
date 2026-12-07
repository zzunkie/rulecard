# Fernhill: a Rulecard published from the builder's download

Fernhill Community Data Fellowship is a fictional grant with three documents (`overview.md`, `terms.md`, `faq.md`) that disagree on the deadline time, the states applicants may live in, and how many reference letters are needed and whether they are required. None of them says which one governs.

On 1 December 2026 these documents were pasted into Rulecard Builder and drafted with `claude-haiku-5-5`. The assistant recorded four differences, two of them on reference letters (the Terms against the Overview and against the FAQ). Acting as the organizer, we chose the Terms for the deadline (11:59 PM Pacific on 15 February 2027) and for residence (Washington, Oregon or Idaho), and the Overview and the FAQ for reference letters (two, required). `published/` holds the files from the builder's zip unchanged, plus `index.html`, standing in for the organizer's own call page, and the host's ignore files.

`published/` is deployed at https://rulecard-fernhill.vercel.app/. Its Rulecard URL, `https://rulecard-fernhill.vercel.app/fernhill_rulecard`, passes the starter repository's `check_partner.mjs` from the desk's origin. Rulecard Desk adds the call from either that URL or the page address, https://rulecard-fernhill.vercel.app/.
