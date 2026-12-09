# Planner

One place that looks across money, food and training.

Status: planned, after training and nutrition.

## Ideas in scope

- **One input for everything.** "Gastei 38 no almoço, comi PF de frango, treinei peito" becomes three drafts (finance, nutrition, training), each confirmed before saving.
- **Monthly review.** Built from aggregated numbers only, for example how much went to delivery and how eating out compares with eating at home, or how weeks with three workouts compare with the rest.
- **Week plan.** Groceries and meals from the person's own recipes and budget, and training days from their availability. It's the person's plan, not a prescription.
- **Bad days are fine.** Missed a workout or a log? The week replans without guilt.

## Data rules

The planner reads through functions each module exports (for example `financeMonthTotals`, `trainingWeekSummary`). It never queries another module's tables directly, and nothing leaves the person's account.
