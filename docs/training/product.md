# Training

Log workouts set by set, see what you lifted last time, and know when to add weight. Plans change on the gym floor, so everything can be swapped mid-session without breaking history.

Status: in development.

## MVP

- Routines (A/B/C or any name) with ordered exercises, target sets, rep range and rest.
- Start a routine or an empty workout.
- Each set is prefilled with the weight and reps from the last time you did that exercise, from any routine.
- Set types: warm-up, working, drop set, to failure. Optional RIR or RPE.
- Supersets.
- Swap an exercise mid-session, add one, remove one, reorder.
- Rest timer.
- History per exercise.
- Works offline at the gym and syncs when the signal is back.

## Next

- Estimated 1RM (Epley and Brzycki) and personal records.
- Weekly hard sets per muscle group, with a 10 to 20 reference band.
- Plate and warm-up calculator.
- CSV export.
- Progression suggestions (below).

## Data model

```
exercise          id, name_key, primary_muscle, secondary_muscles[], equipment, source, license
routine           id, user_id, name
routine_item      routine_id, exercise_id, position, target_sets, reps_min, reps_max, rest_s, superset_group
workout_session   id, user_id, routine_id null, started_at, finished_at, notes
session_exercise  id, session_id, exercise_id, position, replaced_exercise_id null, superset_group
set_entry         id, session_exercise_id, position, kind, weight_kg, reps, rir null, rpe null, done, client_id
```

- A session is a snapshot. Editing a routine never changes past sessions.
- A swap records `replaced_exercise_id`, so the plan's intent is kept and the original exercise's history stays clean.
- History and prefill read by `exercise_id`, across routines.
- `client_id` is a UUID made on the device. Sync upserts by it, so retries never duplicate.
- Data is owned by the user, with RLS keyed by user.

## Progression

Double progression, as a suggestion the person can edit:

- All sets reached `reps_max` with RIR 1 or more: suggest +2.5 kg (upper body) or +5 kg (lower body) and go back to `reps_min`.
- Three sessions without more weight or reps: suggest a variation or a lighter week.

## Exercise library

Start from free-exercise-db (public domain, around 870 exercises with images) with names translated to Portuguese. Items from wger are used only with their license and author stored per item.

## Offline

- Service worker caches the app shell.
- IndexedDB keeps routines, the last values per exercise and the session in progress.
- A mutation queue syncs when online. Conflicts are rare (one person, one session): last write wins per set.
- iOS can evict PWA storage after weeks without use, so the app syncs whenever it can.

## Boundaries

BROC is a logging tool. Users build their own routines; any templates are generic and labeled as such. Exercise prescription is a job for a registered professional (CREF), and the app says so where it matters.
