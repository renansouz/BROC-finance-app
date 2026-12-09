# AI in BROC

AI helps people log faster and understand their data. It never decides money, food or training targets on its own.

## Principles

1. **The model parses, the database answers.** An LLM turns free text ("almocei arroz, feijão e frango") into a structured list validated with Zod. Calories, prices and totals always come from BROC data, never from the model.
2. **Every result is confirmed.** AI output lands on a review screen before anything is saved.
3. **Send the minimum.** Only the text being parsed goes out. No names, emails, weight history or household data.
4. **No side effects from the model.** The model has no tools that write data. Prompt injection inside a food name can't do anything but produce invalid JSON, which is rejected.
5. **Quotas and cache.** Per-user daily limits and a cache keyed by normalized input keep usage predictable.
6. **Explain, don't prescribe.** Summaries describe what happened and suggest an adjustment the person can accept or ignore. No diet or training prescriptions.

## Where the code lives

```
src/ai/
  client.ts       provider call, timeouts, retries, quota check
  schemas/        Zod schemas for every structured output
  prompts/        one file per task, versioned
  tasks/          parseMeal, parseExpense, readScaleScreenshot, monthlyReview
```

Modules call a task, never the provider directly. Swapping providers touches `client.ts` only.

## Planned tasks

| Task                  | Input                           | Output                            | Module    |
| --------------------- | ------------------------------- | --------------------------------- | --------- |
| `parseExpense`        | "gastei 38 no almoço no Pix"    | amount, category, method          | finance   |
| `parseMeal`           | text or voice transcript        | food items with quantity and unit | nutrition |
| `readScaleScreenshot` | screenshot of a smart scale app | weight, body fat, muscle mass     | nutrition |
| `monthlyReview`       | aggregated numbers only         | short summary and one suggestion  | planner   |

## Evaluation

Each task has a fixture set in `tests/ai/` with expected outputs. A change to a prompt or model runs the set and reports accuracy before it ships. Live provider calls never run in CI; fixtures replay recorded responses.
