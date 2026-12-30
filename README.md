# Jacked Potato

A training game that runs as a web app on your phone. Finish a gym, mobility or cardio session and a coloured plate goes on this week's barbell. Sessions, food logging, streaks and daily quests all feed one XP total and one level.

## Put it on your phone

1. Open the site in Safari on iPhone (or Chrome on Android).
2. Tap Share, then **Add to Home Screen** (Android: browser menu, then **Install app**).
3. Open it from the new icon and tap **Set up**.

Do the setup from the Home Screen icon, not the browser tab. The Home Screen app keeps its own data.

## Your data

Everything is stored on the phone, in the browser's local storage. Nothing is sent anywhere. That also means it lives on one device only, so use **Progress > Backup > Save a backup** now and then. The backup is a plain JSON file you can restore on any phone.

## Site lock

The site is open by default. To keep your copy to yourself, open **Progress > Site lock**, pick a passphrase and make a lock code, then put the code in `lock-config.js`. After that the site asks for the passphrase once on each new device.

This is a lock screen, not strong security. The code in this repo is public, so anyone can run their own copy. The lock only keeps other people out of yours. The lock code is a one-way check value, never the passphrase.

## What is in the plan

- Five session types (lower, upper, full body, mobility, easy cardio) in five lengths: 5, 15, 25, 40 and 55 minutes.
- No fixed days. The app rotates the session types and keeps the same muscles from lifting two days running.
- Knee- and back-friendly starting points. Every move is a ladder with easier and harder versions.
- A daily calorie range and protein target from a standard resting-burn formula. The range deliberately gives no points for eating far under it.
- Set-by-set logging for lifts. The **Lifts** tab keeps your current numbers, best sets and a trend for each one, and beating a best set earns XP.
- A log for anything else you do: walks with speed and incline, rides, swims, classes. Each earns a plate for its minutes.
- A potato that changes form at each of twelve ranks and picks up gear from streaks, records and weekly goals.

The numbers are estimates, not medical advice. Sharp pain, swelling or a joint that gives way are reasons to stop and get it checked.

## Files

| File | What it holds |
|---|---|
| `index.html` | The page and its styles |
| `plan.js` | Exercises and session templates |
| `logic.js` | Scoring, calorie maths, streaks, lift history, projection |
| `spud.js` | The potato, drawn in each of its twelve forms |
| `app.js` | Screens, saving, backup |
| `lock.js`, `lock-config.js` | The optional site lock |
| `sw.js` | Offline support |
| `manifest.webmanifest`, `icons/` | Home Screen name and icon |

No build step. Edit a file, push, and the change shows up the second time you open the app.
