<!-- rungs:begin gates@1.2.0 -->
## Gates

`node .ai/rungs.mjs check` runs every tier in [`.ai/gates.toml`](.ai/gates.toml): use it at a
boundary. While working, run `node .ai/rungs.mjs check fast` constantly. **Never weaken a gate to make a change pass**; if a gate is
wrong that is its own work. Every rule you add declares `gated` or `review-only` — there is no third
option. Broke a rule that already existed? Do not restate it, make it mechanical:
**`/harden-rule`**.
<!-- rungs:end gates -->
