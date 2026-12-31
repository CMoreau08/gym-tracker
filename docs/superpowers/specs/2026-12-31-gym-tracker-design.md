# Gym Tracker: Design

Status: approved in conversation, 2026-12-31.

## Intent
A personal gym log, similar to the Strong app, for one person to use on their
phone mid-workout. Their reason for wanting their own rather than Strong was
asked but not given, so stay close to how Strong works.

## Goals
- **Start a workout** empty or from a saved routine (e.g. "Push Day").
- **Log sets:** weight and reps per set, with last time's numbers alongside.
  Checking a set completes it and starts a rest timer (1:30 shown as default).
- **Exercises:** built-in list of common lifts, searchable by name or muscle,
  plus custom exercises.
- **History:** open, edit or repeat any past workout.
- **Progress:** a chart per exercise, with personal records marked.
- **Settings:** switch lb/kg; export everything.

## Rules that matter
- Works with no signal.
- A half-finished workout survives closing the app.

## Non-goals (first version)
Accounts, social features, Apple Watch, multiple users.

## Anti-goals
Losing logged data; logging a set being slow or fiddly mid-workout.

## Approaches
1. **Installable web app (picked).** Added to the home screen; no app store;
   iPhone and Android. Trade-offs, accepted by the user: data lives on one
   phone, exports are the backup, and the rest timer may not alert while locked.
2. **Native / React Native app.** Reliable locked-screen alerts, but needs
   app store or developer signing to install.
3. **Web app with a server.** Sync and automatic backup, but needs accounts and
   hosting, and offline use becomes harder. Too much for one user.

## Builder's calls (not decided by the user)
- Import of an export file is included: without it an export is not a backup.
- Libraries, storage engine, chart rendering, visual styling.
- Changing units converts displayed values; it never alters what was lifted.
- Hosting: needs HTTPS to install and work offline; any static host will do.
