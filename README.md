# music-generator

Web app that generates chord progressions in a key and mode, and shows each chord on a piano, a guitar, or both. It can play everything back with a drum kit and a bass line.

## Features

- Progressions in 21 modes (the 7 modes of the major, harmonic minor and melodic minor scales), with chord types triad, sus2, sus4, 6, add9, 7, 7sus4 and 9, all built from the scale notes.
- Presets filtered by length and mode. Each preset is linked to a groove (bass style and rhythm, drum pattern, chord rhythm). Chords can be locked or rerolled with another chord of the same function.
- Piano and guitar views. Pick a voicing on the piano and a shape on the guitar, the other chords stay voice-led. Several guitar tunings (drop D, half step down, open G, ...).
- Chord rhythms (strums, arpeggios) with a guitar tab.
- Drums: synthesized kits, genre patterns and an editable step grid (12 or 16 steps, hits, accents, ghost notes).
- Bass: styles, rhythm presets, several bass tunings, tab, per-bar lock and regenerate, ending fills.
- Improvise section: scales, positions and close triads on a guitar neck and a keyboard.
- Drone: a held texture over the chords, rendered in an AudioWorklet. Four voices follow the key, shared notes or the root. Five layers (Swarm, Harmonics, Grain, Air, Filter) morph between four corners of a pad, the puck still or moving on an orbit, a wander or a drawn path. Two waves, a drift and a follow on the kick, drums, bass or chords are routed to ten destinations. Ten presets, per-layer locks and a seeded Vary.
- Playback with loop. Each part has its own sound.
- Song library in the settings: songs are kept in the browser (IndexedDB), with open, new, rename, duplicate, delete, import and export of one song or all of them. A demo opens as a copy in the library.
- Demo songs to load from the settings: Korobeiniki, In the Hall of the Mountain King, Canon in D, Mozart's Symphony No. 40 (first movement for a full orchestra), The Four Seasons (Vivaldi, 4/4 and 3/4 for a string orchestra), Greensleeves (6/8, borrowed major chords), Gymnopedie No. 1 (3/4), Gnossienne No. 1, Eine kleine Nachtmusik, Mussorgsky's Promenade played as prog rock, La jument de Michao, Tri Martolod (Breton) and Old Joe Clark (bluegrass, banjo and mandolin), arranged in parts with their own scenes.

## Stack

React 19, Vite, TypeScript, Mantine, Web Audio API. Tests with vitest, lint with oxlint, formatting with Prettier.

## Scripts

```sh
npm install
npm run dev          # dev server
npm test             # vitest
npm run lint         # oxlint
npm run typecheck    # tsc -b
npm run build        # typecheck + production build
npm run format       # prettier --write .
npm run format:check # prettier --check src
```

## Deploy

Pull requests run lint, typecheck, tests and build, and the e2e suite split in three parallel shards, through `.github/workflows/ci.yml`. The Release Please PR is skipped, and `main` is not checked again on push: the deploy runs the same checks before it publishes. The site deploys to GitHub Pages only when a release is created: merging the Release Please PR runs `.github/workflows/deploy.yml`, which can also be started by hand. In the repo settings, set Pages > Source to "GitHub Actions".

## Layout

- `src/theory`: notes, scales, chords, presets and grooves, neck positions, bass lines, drum patterns, chord rhythms. Pure functions, no UI.
- `src/voicing`: piano and guitar voicings and shape search.
- `src/audio`: Web Audio engine, instruments, drum synthesis, playback.
- `src/hooks`: React hooks for playback scheduling and piano/guitar voicing choices.
- `src/components`: React components (chord cards, piano, fretboard, tabs, drum and bass sections).
- `src/test`: shared test helpers. Tests sit next to the module they cover (`*.test.ts`).
