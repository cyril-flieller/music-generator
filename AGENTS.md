# Agent rules

## Browser testing

- Browser testing is automated only: Playwright, headless. Run it locally with `npm run e2e`, or a single project or file while iterating, e.g. `npx playwright test --project=dark-375 e2e/mixer.spec.ts`. CI runs the same suite and stays the gate (`.github/workflows/ci.yml`).
- No manual or hand-driven browser checks, and no ad hoc browser scripts outside `e2e/`.
- While iterating, run only the specs and checks that cover the change. CI runs the full suite and is the gate: do not rerun it locally before pushing.
- A new UI feature comes with a new or extended spec in `e2e/`.
- On an e2e failure, read the report or trace (`playwright-report/`, `test-results/`, or the CI artifacts). Say in the commit whether the app or the test was wrong. Never loosen an assertion or add `waitForTimeout` to get green.
