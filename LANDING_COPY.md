# Landing copy

## Hero

Headline (8 words):

> Find the LLM bill you should be paying.

Subheadline (24 words):

> Describe your workload in plain English. See what you should be paying, which cheaper models still meet your bar, and what you would save.

Primary CTA:

> Estimate my savings

Supporting line under the button:

> Free. No login. About two minutes.

Secondary link:

> See a sample report

## Social proof

**Mocked block. There are no customers yet.** The cards below are placeholder layouts with numbers computed from the published prices in this repo, not testimonials from real people, and they must be replaced with real reports before launch. No quote is attributed to anyone.

- Card 1: "40,000 requests a month, 2,000-token prompt, 500-token answers. $1,440 a month on a frontier model, $360 on a mid-tier model that clears the good-enough bar." Computed from list prices, illustrative workload.
- Card 2: "A nightly ticket-tagging job on 200,000 tickets: $640 a month on a frontier model, $8 on the smallest model that clears the classification tier." Computed from list prices, illustrative workload.
- Card 3: "[Placeholder] 1,200 reports in launch week, 38% showing over $1,000 a month of savings." Invented figures, kept only to show the layout.

## FAQ

**Is my data stored?**

The workload numbers you enter are stored so your report link keeps working, and the public version of that link shows models, volumes and savings only. Your email and company name are stored only if you enter them, and they are stripped from the public version. We never ask for API keys, prompts, or customer data, only counts and averages. Email us and we will delete the report and the email record.

**How accurate is this?**

The arithmetic is deterministic and uses list prices from provider pricing pages, each with the date we checked it. The estimate can still be wrong for five reasons: your token counts are averages, tokenizers differ between models, you may pay below list, we assume you are not already caching or batching, and quality tiers are a judgment drawn from public benchmarks rather than a test on your data. Treat it as a planning estimate, not an invoice. If it is off by more than 20%, tell us and we will fix the model.

**I don't know my token counts. Can I still use it?**

Yes. Describe the workload in plain English, for example "support bot on a frontier model, about 40k chats a month, long system prompt, plus a nightly job that tags 200k tickets". The tool fills in the structured fields, marks which ones it inferred, and lets you correct them before anything is calculated. If the description is too vague it falls back to the manual form with a message saying what it could not work out.

**What does Meterline get out of this?**

Meterline sells committed LLM capacity at a discount and runs a routing gateway. This tool is free, and it is how we find teams whose bills are large enough to be worth optimizing. If your report shows more than $1,000 a month of savings we will offer a call. If it shows less, we will tell you so and offer to email you when prices change for your stack.

**Why doesn't this match my actual invoice?**

Because list price is not what everyone pays. The estimate uses published per-token rates, so compare it against list price for the same token volume. Your invoice may reflect a negotiated rate, off-peak or batch usage, a long-context surcharge (OpenAI prices higher above 272,000 input tokens), or a regional surcharge, and none of those are modelled here. If your real bill is lower than the estimate, the savings we show are probably too high.
