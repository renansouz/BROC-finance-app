# training

Workouts, sets and progression. Spec: `docs/training/product.md`.

Planned layout:

```
exercises/    library, search, substitutions
routines/     routine CRUD
sessions/     active session, set logging, swaps
progression/  1RM, records, double progression (pure)
sync/         offline queue, upsert by client_id
actions.ts
forms.ts
```

Data is per user (RLS by user), never per household.
