# nutrition

Food log, targets and adaptive expenditure. Spec: `docs/nutrition/product.md`.

Planned layout:

```
profile/      sex, age, height, goal, activity
energy/       Mifflin-St Jeor, macros, trend weight, adaptive expenditure (pure)
foods/        TACO import, Open Food Facts, own foods, recipes, portions
log/          meals and entries
weight/       weigh-ins and body measurements
safeguards/   floors, caps and the no-numbers mode (pure)
actions.ts
forms.ts
```

Data is per user (RLS by user), never per household.
