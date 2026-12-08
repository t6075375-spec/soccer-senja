# soccer-senja

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/t6075375-spec/soccer-senja/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/t6075375-spec/soccer-senja/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sepak Bola Senja is an original 5-a-side soccer game set in Indonesia: Senja FC in red against four opponents — Biru Malam, Hijau Rimba, Kuning Petir and Ungu Badai, each faster and harder than the last — across three stadiums (Stadion Senja at dusk, Stadion Malam under floodlights and stars, and Stadion Hujan in the rain, with a cheering crowd in the stands). Play a single 90-minute match or a 4-team mini-tournament (semifinal, then the final, with a champions screen and a bracket on the title screen). You control the red outfield player nearest the ball (white ring, with a stamina bar) with WASD or the arrow keys; Space shoots — hold it to charge a harder shot, with a power gauge over the player — X passes to a teammate, Shift sprints and drains stamina, P pauses, R restarts. Forwards are quicker than defenders, keepers shade toward the ball, and after every goal there is a celebration banner with confetti, a jumping crowd and a slow-motion replay of the goal with a broadcast-style shot analysis (shot speed in km/h and distance in metres), then a fresh kick-off. The celebration itself is alive too: the scoring team runs to the scorer for a bouncing huddle while the conceding team walks back toward its own half. The match can end in a win, a loss or a draw, and the full-time screen shows the final score plus shots (and on target), passes and possession. Press L on the title screen for a penalty shootout: five kicks each, then sudden death — aim with A/D and W/S (or point the mouse at a corner), shoot with Space (or hold and release the mouse to charge power), and when the opponent shoots you are the keeper, guessing the corner before the shot comes (move the mouse or use A/D). Press F for a free-kick mode: five attempts from 25 metres against a three-man wall and a keeper — aim with A/D and W/S (or the mouse), hold Space (or the mouse button) to charge power (too soft and the wall blocks it, too hard and it flies over the bar) and release to shoot. The game is plain static files under `game/` and plays offline — no network request, no external font, image, sound or library; the only sounds are small WebAudio beeps and a crowd roar for kicks, passes, goals, saves and the final whistle.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## Tests

Node suites live in `tests/` (they are not part of the submitted game — `main.ts` only copies `game/` and `screenshots/`):

```sh
node tests/test-soccer-r2.mjs   # rules, possession, tournament boost, full matches
node tests/test-soccer-r2b.mjs  # penalty shootouts, replay, charged shots, controls
node tests/test-soccer-r7.mjs   # goal-celebration huddle, free-kick mode
node tests/test-soccer-r8.mjs   # champions screen, tournament path, no unbounded growth
node tests/test-soccer-r9.mjs   # player separation, huddle spacing, semifinal vs final difficulty
node tests/test-soccer-final.mjs  # the ball never stalls, possession stays plausible
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=cwjpzsw9&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
