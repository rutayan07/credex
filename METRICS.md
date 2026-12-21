# Metrics

## North Star: savings-qualified reports per month

A savings-qualified report is a completed report showing more than $1,000 a month of savings, counted once per company domain. That is the number to run the tool on.

It is the only metric that moves both sides at once. It measures whether the tool found real money rather than whether people clicked, and each one is a named company with a budget problem Meterline can sell into. It stays small enough to read by hand: I can open the last fifteen. Target: 15 a month by month six.

Daily active users is the wrong number because the job is episodic. A team reviews its LLM spend when a bill arrives or a provider changes prices, a few times a year. Optimising for daily return would push the product toward engagement features that have nothing to do with the decision it exists to support.

## Three input metrics

1. Report completion rate: visitors who finish a report, over visitors who start one. Target 30%. This is the honest test of whether the intake is understandable, and the plain-English box exists to raise it.
2. Intake success rate: the share of plain-English attempts that produce schema-valid workload lines without falling back to the manual form, plus the distribution of fallback reasons. Every fallback is a visitor who had to know their token counts after all.
3. Report share rate: public report views per report, and click-through on the Open Graph link. A report pasted into a team Slack is the cheapest route to a second qualified report from the same company, and it is the growth loop.

## What to instrument first

One table, one row per step, written before launch:

`report_id, step, timestamp, company_domain_hash, spend_band, savings_band, model_count, llm_cost_cents, latency_ms, fallback_reason`

Steps: opened, intake submitted, intake failed, review confirmed, email saved, shared, call clicked. Plus an email record carrying source and campaign so a customer can be traced back to the channel that produced them.

This goes in before the launch, not after. The first week of traffic is not repeatable, and a launch measured with only page views tells you nothing about whether the reports were any good.

## The number that would change direction

Median identified savings below $300 a month across 100 reports. That would mean the tool is reaching hobbyists whose spend is too small to commit to anything, and traffic will not fix it. The response would be to stop investing in self-serve growth and go outbound at companies spending over $50,000 a month, selling the audit as a service rather than the calculator as a lead magnet.

The second tripwire is slower: if fewer than one in seven savings-qualified reports books a call within 90 days, the tool is not functioning as a lead-generation asset. Then the choice is to charge for the report or run a separate sales motion.
