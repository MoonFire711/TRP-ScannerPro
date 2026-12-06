# Development tools

Not needed on the server. These let you try the app without a real recorder.

- `mock-recorder.mjs`: a small fake Trunk Recorder Pro. It serves the app, sends made-up calls
  every few seconds over the interface WebSocket and answers call searches. Run it with the path
  to the app folder and to TRP's `client.js` (in the Trunk Recorder Pro source under
  `docs/api/client.js`):
  ```bash
  EVERY=4000 node dev/mock-recorder.mjs ./trp-scannerpro /path/to/trunk-recorder-pro/docs/api/client.js
  ```
  Then open http://localhost:8099/.
- `*-test.mjs`: browser tests run with [Playwright](https://playwright.dev/) against the mock:
  ```bash
  npm install playwright && npx playwright install chromium
  node dev/search-test.mjs
  ```
  Set `CHROME=/path/to/chrome` to use an installed Chrome, or `URL=` to point at another address.
- `make_icons.py`: draws the app icons (needs Python with Pillow).
