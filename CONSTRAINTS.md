# Constraints — Gol Kilat (best-soccer-game-20261207-1600)

Last reviewed: 2026-12-08 by builder (Arlo, subagent session in-window).

## Floor (always enforced, no setup required)

- No new suppression comments, no unimplemented stubs, no empty catch that
  silences a failure.
- No secrets in source (no API key, token, wallet private key).
- No network request from the game: every reference is a `data:` URI or a
  file under `game/`. No CDN, no external font, no external image or audio.
- No `Date.now()` / `Math.random()` in game logic: all randomness comes from
  the seeded RNG (`random.js`, mulberry32). Live play seeds once at boot.
- This file does not get weakened to make a change pass.

## Enforced with numbers

| Dimension | Rule | Checked by | Runs at |
|-----------|------|-----------|---------|
| Determinism | `main.ts` run twice from `/` writes byte-identical `/output` | `diff -r out1 out2` | before commit |
| Grader-style run | `MAKEFUN_OUTPUT_DIR=out node main.ts` exits 0, writes `dossier.json` | local run + kit `grade-local --driver process` | before commit |
| Playtest | Headless autopilot finishes a full match (title -> kickoff -> full time -> results) with no console error | `?selftest=1` + headless `--dump-dom` | before commit |
| Invariants | Score only rises on a goal in play; clock only falls in play; match always ends; no soft-lock | selftest assertions | before commit |
| Screenshots | 4 PNG, 1280x720, each <= 256 KiB, real renders of the game code | `ls -l screenshots/` + visual read at full size | before commit |
| Dossier | `dossier.json` byte-identical to `buildDossier` output, <= 1.5 MiB | `main.ts` run | before commit |
| Text readability | Every word in every screenshot readable at full size, none clipped | visual check | before commit |
| No dead handlers | Every input handler has a caller; every promised control works | audit in `main.js`/`input.js` + playtest | before commit |

## Measured, not yet enforced

| Metric | Today | Direction |
|--------|-------|-----------|
| Dev rank (rounds API) | unrated at build time (submit 18:00 WIB) | must enter top 200 dev / unrated seat |
| Cover readability at 300px | check on contact-sheet scale | scoreboard + ball + both goals visible |

## Exceptions

| ID | Rule | Path | Reason | Owner | Expires |
|----|------|------|--------|-------|---------|
| — | none | — | — | — | — |
