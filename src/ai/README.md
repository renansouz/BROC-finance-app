# ai

Every LLM call goes through here. Rules: `docs/ai.md`.

```
client.ts   provider call, timeouts, retries, quota
schemas/    Zod schema for each structured output
prompts/    one file per task
tasks/      parseExpense, parseMeal, readScaleScreenshot, monthlyReview
```

Modules call a task, never the provider.
