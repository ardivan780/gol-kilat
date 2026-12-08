# Gol Kilat — Make the best soccer game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ardivan780/gol-kilat/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ardivan780/gol-kilat/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5v5 arcade soccer game that plays offline in a desktop browser: a full
pitch, two goals, two teams, a ball with real physics, a scoreboard and a
clock — and a match that always ends. Built for the make.fun bounty
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).

**Gol Kilat** — a lightning derby at the fictional Stadion Pelita. Pelita
Biru take on Kilat Merah in a 90-second match (two 45-second halves). A draw
goes to a best-of-five penalty shootout, so there is always a winner.

## How to play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

| Control | Action |
|---|---|
| WASD / Arrow keys | Move the active player |
| Space (hold) | Shoot — hold to charge, release to strike |
| E / X | Pass to the best-placed teammate |
| F | Tackle (a mistimed tackle is a foul; two fouls earn a yellow card) |
| Shift | Sprint (drains stamina) |
| Q | Switch to the player nearest the ball |
| Click | Shoot toward the mouse |
| P / Esc | Pause — Esc quits to the menu |
| R | Instant rematch from the results screen |
| M | Mute |

## What is in the game

- **Modes:** Quick Match, a 4-club Tournament (semi-final + final + trophy),
  a Penalty Shootout, and local 2-player (P1 WASD + Space, P2 arrows + `.`).
- **Depth you can see:** passing, pressing, shooting and stamina that reward
  shaping a move rather than chasing the ball; a Momentum meter fills from
  completed passes, clean tackles and shots on target, and a full meter turns
  the next shot into a Power Shot.
- **Fair keepers:** both goalkeepers run the same code at the same difficulty
  — Rookie, Pro or World Class — with reaction delays and aim error, so a
  well-placed shot beats them and a soft straight one does not.
- **Rules on show:** kick-ins, free kicks after fouls, yellow cards, halves,
  and penalties when a match is level.
- **Feel:** goal celebrations with confetti, a horn and a roaring crowd,
  ball trails, a screen shake on power shots, the woodwork's metallic ping,
  and fully synthesised WebAudio sound (whistle, kicks, horn, crowd) — no
  audio files, no network, no downloads.
- **Deterministic:** a fixed 1/120 s timestep and a seeded RNG, so
  `?shot=cover&seed=1` stages the same frame every time.

## Layout

```
main.ts                  # entrypoint: copies game/ + screenshots/ to /output, writes dossier.json
vendor/makefun-game.ts   # the kit's dossier library, copied unchanged
game/
  index.html             # the page a browser opens
  styles.css             # page chrome
  src/
    config.js            # every tunable number: pitch, ball, players, difficulty
    random.js            # mulberry32 seeded RNG
    pitch.js             # the stadium: stands, crowd, lines, goals, adverts
    ball.js              # ball physics: friction, post bounces, goal lines
    players.js           # movement, sprint/stamina, tackle, shoot, pass
    ai.js                # role AI: goalkeeper, defender, midfielder, striker
    match.js             # the state machine: menu, play, goals, penalties, results
    tournament.js        # the 4-club bracket
    input.js             # keyboard + mouse
    audio.js             # synthesised WebAudio: whistle, kick, post, horn, crowd
    effects.js           # confetti, sparks, screen shake (canvas 2D particles)
    render.js            # players, ball, scoreboard, banners, screens
    shots.js             # ?shot=cover|kickoff|goal|end — deterministic scenes
    main.js              # boot, fixed-step loop, self-test
screenshots/              # 4 real renders of the game (1280x720)
shots.json               # screenshot name -> ?shot= query
```

## Licence

MIT — see `LICENSE`.
