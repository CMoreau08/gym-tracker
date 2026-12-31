# Gym Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (native, inline). Steps use checkbox syntax.

**Goal:** An installable, offline, single-user gym log for a phone.

**Architecture:** Static ES modules, no build step. Pure logic modules (units, exercises, workout, stats, backup) are unit-tested in Node; views render HTML strings and are tested in a real browser. IndexedDB holds saved data; the in-progress workout is written synchronously to localStorage on every change, so a killed app loses nothing.

**Tech Stack:** Vanilla JS, IndexedDB, service worker, `node --test`, preinstalled Playwright. No runtime dependencies.

**Spec:** `docs/superpowers/specs/2026-12-31-gym-tracker-design.md`

## Global Constraints
- Works offline; every shipped file is in the service worker's cache list. All URLs relative (may be hosted under a subpath).
- Each set stores the weight **and unit it was entered in**; changing units only converts display.
- Default rest 90 seconds. Default unit lb. No accounts, no network calls.
- All user text is HTML-escaped. Inputs at least 16px (stops iOS zoom); tap targets at least 44px.

## Data shapes
- Set: `{weight: number|null, unit: 'lb'|'kg', reps: number|null, done: boolean}`
- Workout: `{id, name, startedAt, endedAt|null, exercises: [{exerciseId, sets: Set[]}]}` (times are epoch ms)
- Routine: `{id, name, exercises: [{exerciseId, sets: number}]}`
- Exercise: `{id, name, muscle, custom?: true}`

## Review Focus
1. Decimal comma or junk in a number box: "62,5" is 62.5; junk is null, never NaN. (Task 1)
2. Finishing with unchecked sets: only checked sets are saved; none checked means nothing is saved. (Task 1)
3. Importing a wrong or damaged file: clear message, existing data untouched. (Task 1)
4. Timer after the phone was locked: correct remaining time, from an end timestamp rather than ticks. (Task 2)
5. Exercise names containing HTML: shown literally. (Task 2)

### Task 1: Logic and storage
**Files:** Create `package.json`, `js/{units,exercises,workout,stats,backup,db}.js`; Test `tests/*.test.js`

**Produces:**
- units: `parseNum(text): number|null`, `convert(weight, from, to): number` (rounded to 0.1; same unit returns input), `e1rm(set): number` (Epley, in kg; 1 rep = the weight)
- exercises: `BUILTIN: Exercise[]`, `MUSCLES: string[]`, `search(list, query, muscle): Exercise[]` (every word must match name or muscle)
- workout: `start({name, exercises, history, unit, now}): Workout`, `newSets(exerciseId, count, history, unit): Set[]`, `finish(workout, now): Workout|null`, `toRoutine(workout, name): Routine`
- stats: `lastSets(history, exerciseId): Set[]`, `records(history, exerciseId): {weight, e1rm, reps}` (Sets or null), `prKeys(history): Set<"workoutId:exerciseIndex:setIndex">`, `series(history, exerciseId, unit): {metric:'e1rm'|'reps', points:[{t, value, workoutId}]}`
- backup: `makeBackup(data): string`, `parseBackup(text): data` (throws Error with a readable message)
- db: `load(): Promise<{workouts, routines, exercises, settings}>`, `put(store, value)`, `remove(store, id)`, `replaceAll(data)` (one transaction)

- [ ] Write failing tests for each function, including Review Focus 1 to 3, lb/kg exactness, PRs (first session is a baseline, not a PR; bodyweight compares reps), and a workout edited into the past
- [ ] `npm test`: fails, modules missing
- [ ] Implement; `npm test`: all pass
- [ ] Commit

### Task 2: Screens
**Files:** Create `index.html`, `styles.css`, `js/{app,ui,timer,chart}.js`, `js/views/*.js`; Test `tests/e2e.mjs`

**Consumes:** everything in Task 1.
**Produces:** tabs Workout, History, Exercises, Settings; the active-workout screen; exercise picker; exercise detail with chart and records; `remaining(endAt, now): number` in timer.

- [ ] Write a failing browser test: log a workout with last-time values, rest timer, reload mid-workout, finish, history edit and repeat, routine from a workout, custom exercise with HTML in its name, unit switch, export then import, Review Focus 4 and 5
- [ ] Implement; the browser test passes with no console errors
- [ ] Look at screenshots at phone size and fix what is wrong
- [ ] Commit

### Task 3: Install and offline
**Files:** Create `manifest.webmanifest`, `sw.js`, `icons/`, `README.md`; Test: extend `tests/e2e.mjs`

- [ ] Failing test: go offline, reload, app still loads and logs; every file under `js/` is in the cache list
- [ ] Implement: precache on install, serve cache first, version the cache name
- [ ] All tests pass; commit
