# Office Hour (Nov 24, 9am PT) - Q&A Summary

Answers from the Open Agentic Web Challenge office hour, hosted by Olivier Francon and Paul Jarratt (Cognizant AI Lab), with the Mozilla team. The short version: judges want a useful agentic website, not a technical demo; visitors bring their own LLM key; and you can edit your submission right up to the deadline.

A second office hour runs at 9pm Pacific for participants in other time zones. Check the FAQ in the repo README for further answers.

## Judging and evaluation

What are the judging criteria? Judging has two stages. Stage 1 is pass/fail: does the project conform to the Open Agentic Web minimum viable spec in the submission requirements? Stage 2 scores projects on:

- Technological implementation: how well it is built and how effectively it uses the Open Agentic Web spec.
- Design: a complete, coherent product experience, not just a technical proof of concept.
- Potential impact: a credible, specific case for solving a real problem for a real audience, backed by what is demonstrated.
- Community contribution: any tools or services you built and shared with the community along the way.
- Quality of the idea: a creative, non-obvious use of an Open Agentic website that shows real understanding of the problem space.

The criteria are deliberately broad to leave room for creativity. Full details are in the rules on Devpost.

### 2. What matters most to the judges?

Usefulness. We know the technology works; the question is where agents add real value. A site whose normal interface is already simple (booking a ride, say) gains little from an agent. Show a problem agents solve that the plain site can’t.

3. What do judges look at first: the manifest, runtime.js or the video? Most likely your submission text and project description. An automated script will first filter out invalid submissions. After that, judges focus on the idea and how useful the website is more than the underlying code.

4. Will submissions be scored automatically? Depending on volume, automated tools may rank or score submissions so judges can focus on the strongest. Make sure your submission clearly addresses each of the criteria above.

5. Are submissions reviewed as they come in? No. Judges review everything after the deadline, over about one week. Changes made after the deadline may not be seen. The Cognizant AI Lab team is browsing entries as they arrive to share inspiring examples with the community (always with permission), but they are not judges and have no influence on results. Judges are listed on Devpost.

6. Is the video the most important part? No, but every submission must include one. Ideally judges will try your site themselves; the video helps them understand what to do when they get there.

7. What should the video show? (It must be under 2 minutes.)

- Someone actually using the website, through one or a few interactions.
- A narration of what is happening. A voiceover tool is fine.
- The problem you are solving, and what the site can do with agents that it couldn’t without them.

8. My six agents are deployed independently. How do I show judges they really interoperate, rather than being six endpoints run by one coordinator? Either architecture is fine. Don’t treat it as a technical proof; treat it as a user experience problem. Judges should be able to use the site and see the interactions themselves. Two built-in signals also help: the JSON file listing connected agent networks, and the consent pop-up shown when an agent takes an irreversible action on another website.

9. How long must my website stay live? Until one week after judging ends: 18 January, 5pm Pacific. Judges may ask some entrants, particularly winners, to keep sites up a little longer, as winners are expected to be announced at Davos. Sites that keep running after the challenge are a strong signal of real value.

## Building your agentic website

10. My project has an agent manifest, runtime.js and index.html. Is that enough? Not quite. You also need an agent network: a JSON file describing the agents that act on your website. If those agents take actions on your site, you will also need an actions.json that specifies what they can do.

### 11. How can I check my site complies with the spec?

The skills in the Agentic Web repo (https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website/scripts) include a validation script, and if you use a coding agent you can ask it to test your agent network. Community members have also built validators (such as Agent Atlas) that check spec compliance and whether your site is reachable from outside; links are in the repo. A Node command-line version was shared in the session chat. An official, simpler validation tool is planned before the deadline; run it well ahead of submitting so you have time to fix issues.

### 12. Do I have to use the runtime and UI provided in the repo?

No. The runtime is one example implementation. You can write your own (a big job) or adapt any component. Many submissions share the same UI, so feel free to blend the model configuration, chat or other screens into your own site design. It’s your website. The only hard requirement is compliance with the spec, so other sites can connect to yours.

### 13. Can I use AI coding assistants?

Yes. Use Claude Code, Codex or any other AI assistance you like. The challenge is complex, and these tools help.

I’m new to this. Can I pick a problem, create a sample dataset and build a site to show how agents interact? Yes. Synthetic data or a mock-up is fine. A real website already serving real users is better, but a good idea demonstrated with sample data is perfectly acceptable. Almost everyone is new to this: until now, agents have usually been third parties acting on a website, not part of the website itself.

### 14. Should I show the whole multi-agent workflow on one dashboard, or split it across screens?

There’s no single answer; experiment to see what fits your use case. Sometimes you want to hide the technology so anyone can use it without thinking. Other times users need to see what’s happening, and a clear view of agent communication, approvals and results helps them trust and use the site. A visible workflow can also be a strong demo of how agents follow links between sites much as HTML follows hyperlinks.

### 15. How does the spec keep agents safe?

Whenever your site connects to another agent network, it must ask the user to allow that connection (once, or for all connections to that agent), so nothing happens behind their back. Agent instructions and tool lists are readable, much like HTML source, so users and community-built tools can inspect what an agent does and flag problems.

### 16. Will I hit technical limits connecting two websites?

Probably. The challenge deliberately uses only existing web technologies, so expect to handle CORS issues and questions of trust between sites. If you want to explore what a fuller agentic web needs, see MIT’s Project NANDA (https://projectnanda.org/#/./home/13.NANDAIndex), which is working on exactly these open challenges.

## Models, API keys and cost

### 17. My app uses a shared AI API key with rate limits. Could that affect judges’ testing?

Your app shouldn’t supply tokens at all. The challenge is built on bring your own key: visitors pay for the intelligence they use and choose which LLM to run, so they control the cost. A site paying for every visitor’s tokens would go bankrupt fast if it succeeded. You may offer a server-side LLM, but the model is to push that cost to the visitor. Judges will pay for their own LLM tokens.

### 18. Why does bring-your-own-key matter?

It makes clear whose interests are involved. With a “free” third-party assistant, you can’t see whether its recommendations reflect undisclosed commercial deals. Running the agent in the browser on the visitor’s own key puts control back with users and website builders.

### 19. Which LLM should my site work with?

Ideally any, including small ones. Visitors might run a 3B-parameter open-weight model locally or a frontier model from a major provider, so test across both ends. Large models can surprise you too. If your logic needs more (a long context window, strong maths, a 20–30B+ model), say so on your site and in your submission so judges pick a suitable model.

### 20. Any tips for getting good results from small models?

Keep each agent simple, with one or a few tasks. Small models do well when they have only a few choices or actions to handle.

### 21. Should I train my own model or use an existing open-weight one?

Use an existing model. Training is expensive and hard; fine-tuning is simpler but still takes skill and compute. Hugging Face hosts many fine-tuned open models, and many are available through Otari. To use a Hugging Face inference endpoint, add your Hugging Face key in Otari, since it isn’t yet a built-in hosted provider there. Remember a custom model only works for visitors if it’s widely available, or if you host it and pay for the compute.

### 22. How can builders on a tight budget keep costs down?

Open-weight models are usually much cheaper than proprietary ones; DeepSeek models are very cheap, and a few dollars of credit can last a long time at cents per call. Otari credits went to the first 100 participants and have run out, but the team will announce any new round.

### 23. What changed in the latest repo release?

A new version was tagged with several updates, including an OAuth integration with Otari contributed by the Mozilla team, so you no longer need to copy and paste API keys. The README FAQ was also updated.

## Submissions and eligibility

Can I update my submission after sending it?

Yes, as often as you like until the deadline.

### 25. Can I enter more than one project?

Yes. Multiple submissions are welcome if you have more than one good idea, and each can be edited until the deadline.

### 26. I’m under 18. Can I enter on my own?

The rules require entrants to have reached the age of majority in their country (18 in many countries). If you haven’t, the safest route is to have a parent or legal guardian register on Devpost and form a team with you.

### 27. I only have a mobile phone and limited internet. Can I still take part?

Yes. Agentic websites in this challenge are static sites, so you can build with GitHub (including its mobile app), Vercel or browser-based tools from a phone or tablet. Bandwidth needs are low: a simple site without heavy media is enough, and calling an agent is just sending a short message to an endpoint. Consider saying in your submission that your site is designed mobile-first for limited connectivity.

### 28. How can small builders contribute to the standard?

Share what you build. Community-made tools, such as the validators already in the repo, count toward the community contribution criterion and help everyone build safer agents.

For more inspiration, read the Cognizant AI Lab blog, including Chief AI Officer Babak Hodjat’s post on the arbiter (https://www.cognizant.com/us/en/ai-lab/blog/ai-agent-negotiation-open-agentic-web) and agent-to-agent negotiation. More posts will follow on Devpost and the blog through the challenge.

## Questions?

If you have any questions about the hackathon, please post on the discussion forum.
