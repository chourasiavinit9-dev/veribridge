# Writing an adapter

An adapter is everything domain-specific. The pipeline, breaker, ledger, caching, API and UI stay the same.

```ts
export const myAdapter = defineAdapter({
  id: 'clinical',                 // must be added to ADAPTER_IDS in constants.ts
  label, description, placeholder,
  extractionSchema,               // Zod: what Gemini must extract; must include mediaText: string
  extractionInstructions,         // domain wording appended to the shared safety rules
  gateQuestions,                  // yes/no questions for the Decisions API
  floor(text),                    // deterministic emergency rules, no AI
  verify(extract, context),       // rule tables and public-data lookups -> Evidence[]
  plan(input),                    // actions and dispatchable artifacts
})
```

Then register it in `src/lib/core/registry.ts`.

## Contract

- `floor` returns `{ emergency, reasons, actions }` and must work with all AI calls failing. It runs on typed text and again on `mediaText` (voice transcript or text in a photo).
- `verify` must mark anything it could not confirm as `verified: false`; never throw for a failed lookup.
- `plan` may return artifacts; the pipeline withholds them when confidence is low.
- Use `context.providers.fetchJson` for lookups so tests can inject fixtures.

## Included adapters

| Adapter | Files | Verification sources |
|---|---|---|
| Clinical | `src/lib/adapters/clinical/` | Curated interaction seed table (`drugs.ts`), CPCB AQI from Open-Meteo (`aqi.ts`) |
| Civic | `src/lib/adapters/civic/` | Google Fact Check Tools (`factcheck.ts`, optional key), USGS feed (`usgs.ts`), Open-Meteo weather with IMD thresholds (`weather.ts`), fixed safety advice (`advice.ts`) |

## Extending the interaction data

`INTERACTIONS` in `drugs.ts` is a small curated seed. To use a larger dataset, replace it with a loader that returns the same `Interaction[]`. Check the dataset's licence first; none is bundled here.
