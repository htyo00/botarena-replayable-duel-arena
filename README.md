# botarena-replayable-duel-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/htyo00/botarena-replayable-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/htyo00/botarena-replayable-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a replayable sealed-bid duel arena for autonomous bots: two bot
strategies bid on 30 delivery orders (size 1–5, price ceiling 8–28, cost
3 points per unit, 24 capacity each), the lowest valid bid wins, equal bids
go to fixed seat A priority, and the same orders are played twice with seats
swapped. Same seed + same bots always produce the same duel log, proven by
the log hash shown on the arena and replay screens.

## Open the app

No build step, no network. Serve the `game/` folder with any static server:

```sh
cd game && python3 -m http.server 8000
# then open http://localhost:8000 in desktop Chrome
```

Screens: **Arena** (live duel, play/pause/step both ways), **Replay**
(reopen any duel from its seed, step order by order, see why each order was
won or lost), **Leaderboard** (round-robin of all 6 built-in bots, both seat
orders, league points 3/1/0), **Versions** (bot version X vs Y against the
same three opponents on the same seeds, with every order whose result
changed), **Developer** (bot interface, JSON export/import of a duel log).

Built-in bots, all deterministic: Sprint (cost+2 volume), Marge (margin),
Taktik v1 (capacity-adaptive), Taktik v2 (ceiling-aware), Zufall-fix
(seeded pseudo-random), Wall (only rich orders).

## The bot interface

A bot is a JavaScript object with a `bid(state)` function. It receives only
what it may see and returns a whole-number bid or `null` to pass:

```js
import { defineBot } from "./game/src/bot-interface-and-reference-bots.js";

export const myBot = defineBot("MyBot", "what it does", (state) => {
  // state: { seed, playing, seat, orderIndex, ordersLeft,
  //          size, ceiling, cost, capacityLeft, score }
  if (state.capacityLeft < state.size) return null;
  return Math.min(state.ceiling, state.cost + 2); // must beat cost
});
```

## Add a bot

1. Write it with `defineBot(name, tagline, bidFn)` in
   `game/src/bot-interface-and-reference-bots.js`.
2. Add it to `REFERENCE_BOTS` — it joins Arena, Replay, Leaderboard and
   Versions at once.
3. Keep it deterministic: no `Math.random()`, no clock. Use
   `seededRandom(seed + …)` from `game/src/duel-engine.js`, like Zufall-fix.

## Duel log JSON

The Developer screen exports the full duel log (seed, orders, both playings,
every bid, winner, capacity and score) and imports one back: the log hash is
recomputed on import and a tampered log is refused.

## Entry program

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the kit's `buildDossier`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

MIT licensed. No libraries, no network requests, no tracking.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
