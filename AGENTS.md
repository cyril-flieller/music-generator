# Agent rules

## Browser testing

- Browser testing is automated only: Playwright, headless. Run it locally with `npm run e2e`, or a single project or file while iterating, e.g. `npx playwright test --project=dark-375 e2e/mixer.spec.ts`. CI runs the same suite and stays the gate (`.github/workflows/deploy.yml`).
- No manual or hand-driven browser checks, and no ad hoc browser scripts outside `e2e/`.
- Before pushing a UI change, run `npm run e2e` headless along with `npm run typecheck`, `npm run lint`, `npx prettier --check src`, `npm test` and `npm run build`.
- A new UI feature comes with a new or extended spec in `e2e/`.
- On an e2e failure, read the report or trace (`playwright-report/`, `test-results/`, or the CI artifacts). Say in the commit whether the app or the test was wrong. Never loosen an assertion or add `waitForTimeout` to get green.
