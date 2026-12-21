import type { TaskType } from "../../data/tiers";

// A warm cache over a stable repeated prefix typically lands near a 70% hit
// rate, while cold or shifting prompts do worse, so 70% is a defensible
// steady-state planning assumption.
export const CACHE_HIT_RATE = 0.7;

// The catalog notes that Gemini explicit caching defaults to a 1-hour TTL;
// assume one hour as the retention period for any provider that bills storage.
export const CACHE_RETENTION_HOURS = 1;

// Meterline's committed-capacity discount is an assumption about Meterline's
// own pricing, not a published provider price: committed spend takes a flat
// 20% off the post-lever cost and is applied last.
export const COMMITTED_DISCOUNT = 0.2;

// Named routing shares by task type. These are the shares of requests that may
// move to the cheapest tier-3 model while the rest stay on the step-1 model.
export const ROUTING_SHARE: Record<TaskType, number> = {
  // Chat is broad, so route a modest 35% of simple turns to tier 3 and keep
  // most traffic on the step-1 model where nuance and instruction-following
  // matter more.
  chat: 0.35,
  // Classification and extraction are narrow, structured tasks that are easy
  // to spot-check, so half the traffic can use tier 3 while higher-stakes
  // extractions stay on the step-1 model.
  "classification-extraction": 0.5,
  // Routine summarisation tolerates economy models, but 35% leaves the bulk
  // of long, nuanced or sensitive summaries on the step-1 model.
  summarisation: 0.35,
  // Generated code is correctness-sensitive and tier-3 models are not a safe
  // default for code changes, so keep 100% on the step-1 model.
  "code-generation": 0,
  // Grounded RAG questions can send simple lookups to tier 3 for 30% of
  // traffic, while ambiguous or multi-hop questions remain on the step-1
  // model.
  "rag-qa": 0.3,
  // Multi-step planning and tool use are error-amplifying, so tier 3 is unsafe
  // and 100% stays on the step-1 model.
  "agentic-multi-step": 0,
};
