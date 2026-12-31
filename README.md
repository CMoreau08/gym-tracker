# Gym Tracker

A personal workout log that installs to your phone's home screen and works with no signal.
Your data stays on the phone. Use Settings > Export for backups.

- `npm start` runs it at http://localhost:8080
- `npm test` checks the logic; `npm run e2e` drives the app in a browser (needs Playwright)

There is no build step: upload the folder to any static HTTPS host, such as GitHub Pages.
When you change a file, also change `VERSION` in `sw.js`. Installed apps then update themselves when next opened.

To install: open the address in Safari (Share > Add to Home Screen) or Chrome (menu > Add to Home screen).
Install before logging, because on iPhone the home-screen app keeps its data separate from Safari.

The body drawings in `body/` come from js-rich-body-highlighter (MIT licence, see `body/LICENSE.txt`).
