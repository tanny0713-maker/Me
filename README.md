# Me

A personal training and nutrition tracker for gaining lean mass (with a glute
and shoulder focus) while keeping body fat low. It is a single web page that
works on a phone and keeps every entry only in your browser.

## What it does

**Daily log**
- Log meals (kcal, or just protein / carbs / fat and the calories are worked out),
  workouts and steps.
- Shows calories eaten vs burned, today's balance (surplus or deficit) and the
  lean-gain target intake (burn + your chosen surplus, 200 kcal by default).
- Macro targets: protein and a fat minimum from body weight, and every other
  calorie goes to carbs.
- A protein bar with one-tap high-protein add-ons (Greek yogurt, eggs, shake,
  tofu, tuna, ...) for days when protein runs short.
- Last-7-days table with average balance and the estimated weight change.

**Body (InBody)**
- Enter each InBody scan: weight, skeletal muscle mass, body fat mass or %,
  BMR, visceral fat level, score.
- Charts of muscle, body fat % and weight over time, and a plain-language check
  on whether you are gaining muscle without adding fat, with a suggestion
  for the surplus.
- "Use latest scan" copies weight, body fat % and the measured BMR into the
  calorie calculations.

**Workout plan**
- Three full-body sessions (A / B / C) on non-consecutive days, each with extra
  glute and shoulder work (about 29 glute and 16 shoulder sets a week).
- Log weight and reps for every set. The next session suggests the load using
  double progression (all sets at the top of the range, then add weight).
- Saving a session also adds it to that day's movement in the daily log.

## How the numbers are calculated

- **BMR:** the measured InBody BMR if you entered one, otherwise
  Katch-McArdle from lean mass (needs body fat %), otherwise Mifflin-St Jeor.
- **Daily burn:** BMR x 1.2 (daily life) + workouts + steps.
  Workouts use (MET - 1) x weight x hours so resting calories aren't counted
  twice; a calorie figure from a watch overrides this. Steps use
  0.0005 kcal per step per kg.
- **Balance:** eaten - burned. **Target:** burned + surplus.
- **Weight change estimate:** about 7,700 kcal per kg.

These are estimates. Use the InBody trend every 4–6 weeks to adjust the surplus.

## Running it

It is plain HTML and JavaScript modules, so there is nothing to install.

```sh
npm start        # serves the folder at http://localhost:8000
npm test         # runs the unit tests (Node 20+)
```

It can also be hosted as-is on GitHub Pages.

## Privacy

This repository is public, so it contains no personal data. Everything you log
stays in your browser's local storage. Use **Export backup** to save a JSON copy
and **Import backup** to restore it on another device.
