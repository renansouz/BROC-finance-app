# Nutrition

Log what you eat in Brazilian portions, see an energy target that adapts to your real data, and understand why your weight is moving the way it is.

Status: in development.

## MVP

- Profile: sex, age, height, weight, activity level and goal (lose, maintain, gain).
- Starting target from Mifflin-St Jeor, shown as a range, with macro targets.
- Daily weight log with a trend line.
- Food log by meal, from the TACO table, your own foods, recipes and saved meals ("same as yesterday").
- Household portions: spoon, ladle, plate, unit.
- Barcode lookup through Open Food Facts.
- Safeguards (below) from day one.

## Next

- Adaptive expenditure and weekly check-in.
- "Goal vs trend" alerts, written without guilt.
- AI logging from text or voice (see `docs/ai.md`).
- Reading a smart scale screenshot.
- Native app with Apple Health and Health Connect.

## Starting estimate

Mifflin-St Jeor, the most accurate of the common equations (within 10% of measured resting expenditure for about 82% of non-obese adults):

- men: 10 × weight(kg) + 6.25 × height(cm) − 5 × age + 5
- women: 10 × weight(kg) + 6.25 × height(cm) − 5 × age − 161

Total expenditure = resting × activity factor (1.2 to 1.9). The activity factor is the biggest source of error, so the result is shown as a ±10% range and replaced by the adaptive estimate once there is enough data.

Katch-McArdle (370 + 21.6 × lean mass) is an advanced option for people with a reliable body fat measurement. Smart scale numbers are never fed into it without a warning.

## Targets

- Protein: 1.6 g/kg by default, adjustable from 1.4 to 2.2 g/kg.
- Fat: 20% to 35% of energy (15% to 30% while losing).
- Carbs: the rest.
- Weight loss: 0.5% to 1% of body weight per week. Gain: 0.25% to 0.5%.

## Adaptive expenditure

Energy balance solved backwards on smoothed data:

1. Trend weight: exponential moving average (α ≈ 0.1 per day), with missing days interpolated.
2. Expenditure ≈ average intake over 14 to 28 days − (trend change × 7,700 kcal/kg) ÷ days.
3. The estimate is smoothed again, and the suggested target moves at most 100 to 150 kcal per week.
4. Later: a Kalman filter over [weight, expenditure] starting from Mifflin, which gives a confidence interval for free.

Data needed: weight at least 3 times a week (daily is best, in the morning) and intake on 6 of 7 days. Days without a log are left out, never counted as zero. Estimates settle in 2 to 4 weeks. Body measurements (waist, hips) can be monthly; weight can't, because daily swings from water, salt and the menstrual cycle are as big as the change being measured.

Consistent under-logging cancels out: the estimate comes out lower by the same amount, and the target still works.

## Goal vs trend

Only after 14 days with 8 or more weigh-ins and 10 or more logged days. If the trend moves against the goal for two weeks, BROC shows what happened, the likely reason from the person's own logs (weekends, missing days, drinks and oil often forgotten) and a suggested target. The person accepts, keeps the current one, or reaches out to a nutritionist.

## Food data

| Source                  | Use                            | License                                  |
| ----------------------- | ------------------------------ | ---------------------------------------- |
| TACO (NEPA/Unicamp)     | main base, 597 Brazilian foods | reproduction allowed with attribution    |
| IBGE household measures | spoons, ladles, plates         | public, with citation                    |
| Open Food Facts         | barcodes                       | ODbL, attribution, kept in its own table |
| USDA FoodData Central   | gaps and micronutrients        | public domain                            |
| TBCA (USP)              | only with written permission   | CC BY-NC-ND                              |

Foods and recipes people create are private by default.

## Safeguards

- 18+ only.
- No target below estimated resting expenditure, and no suggested intake below about 1,200 kcal (women) or 1,500 kcal (men).
- Loss capped at 1% of body weight per week; no loss goal below BMI 18.5.
- A "no numbers" mode that hides calories and weight.
- No punishing streaks and no red alarms.
- Help resources when someone reports bingeing or extreme restriction.

## Boundaries

BROC estimates and records. It doesn't prescribe diets: dietary prescription is a nutritionist's job (Law 8.234/1991). Copy says "estimated target" and "suggested adjustment", never "your diet" or "meal plan". Health data is sensitive under LGPD and needs specific consent (see `docs/security.md`).
