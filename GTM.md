# Go-to-market

Meterline is fictional, so everything below is a reasoned assumption about how this tool would find its first users, not research. No market size figure, customer quote, or survey result is claimed.

## The one user

The Head of Engineering at a Series A B2B SaaS company: 20 to 60 employees, roughly $8M to $20M raised, with one LLM feature that has been in production for at least two quarters. At this size that person usually wrote the original integration, still holds the provider keys, and signs off the invoice. They picked a frontier model at launch because it was safe, and never revisited it.

## The moment

Three things send them looking, and they tend to land in the same week of the month:

- The invoice arrives, up again, with no clear reason why.
- The finance lead asks for next quarter's forecast and wants a number they can defend.
- A provider ships a new flagship or changes prices, and the team asks whether to switch.

What they type into a search box: "how to reduce openai api costs", "llm cost calculator", "gpt vs claude price per token", "cheapest model for classification", "prompt caching savings". Nobody searches for "LLM cost optimizer", so the tool has to meet the phrase they already use.

## Where they spend time

Hacker News, especially Show HN and threads where people post their infrastructure spend. r/LocalLLaMA and r/ExperiencedDevs. The Latent Space and AI Engineer Discords, and the MLOps Community Slack. TLDR AI and Ben's Bites newsletters, earned mentions only. Simon Willison's blog, where this audience reads about pricing changes. X lists of AI infrastructure and platform engineers. The OpenAI and Anthropic developer forums.

## First 100 users in 30 days, no paid budget

A user is someone who completes a report, not a visitor.

- Show HN launch in week two, titled with a number rather than a product name: "Show HN: what your LLM workload would cost on every cheaper model". A front-page day brings 3,000 to 6,000 visitors; a mid-list day brings about 300. At a 30% completion rate the realistic middle case is 1,200 visitors and 360 reports.
- 40 hand-written teardowns. Find public posts where someone states their workload or bill (HN comments, X posts, Reddit threads, blog posts about inference costs), compute the report for their numbers, and reply with the link. About an hour each and roughly 8% click through; the replies are the most credible thing the founder does all month.
- 6 posts in the communities above, each carrying the worked example and its numbers in the post body, so the link is a detail rather than the ask.
- 3 earned newsletter mentions, pitched as a free calculator plus the example.

100 reports is a floor: one good launch day clears it. The number that matters is 100 reports from teams spending over $10k a month, roughly one in ten if the engine's savings distribution holds.

## The channel only Meterline could use

A quarterly price disclosure: what committed LLM capacity actually cost. Meterline buys capacity in bulk, so it knows the street price behind the list price. Publish the median and range it paid per million tokens across providers last quarter, next to list price, with the models named. Aggregate and anonymised, never a single customer's contract.

No independent calculator can publish that, because you can only disclose a price you actually paid at volume. Provider pages give list; Meterline can give the real number. That page is what HN and the newsletters link to, and every link is an entry into the optimizer. The committed-capacity lever then uses the current quarter's disclosed discount, so the saving a visitor sees is Meterline's own number rather than a generic 20%.

## What good week one looks like

- 500 visitors, 150 completed reports, 40 emails saved.
- 15 reports showing over $1,000 a month of savings, 2 calls booked.
- A median report saving above $300 a month.

Bad week one is not low traffic. It is 150 reports where 120 show under $50 of savings: the tool reached people with nothing to buy.
