// A warm cache over a stable repeated prefix typically lands near a 70% hit
// rate, while cold or shifting prompts do worse, so 70% is a defensible
// steady-state planning assumption.
export const CACHE_HIT_RATE = 0.7;

// The catalog notes that Gemini explicit caching defaults to a 1-hour TTL;
// assume one hour as the retention period for any provider that bills storage.
export const CACHE_RETENTION_HOURS = 1;
