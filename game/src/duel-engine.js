// duel-engine.js — the one sealed-bid engine behind every BotArena screen.
// Rules: 30 orders, size 1-5, ceiling 8-28, cost 3/unit, 24 capacity each,
// lowest valid bid wins, seat A wins ties, same orders played twice swapped.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "A"; // fixed tie-break, shown on every screen

export function hashSeedText(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seedText) {
  let state = hashSeedText(seedText) || 1;
  return function nextRandom() {
    state = (state + 1831565813) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createOrdersFromSeed(seed) {
  const rand = seededRandom("orders:" + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rand() * 5),
      ceiling: 8 + Math.floor(rand() * 21),
    });
  }
  return orders;
}

export function bidProblem(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return "passed";
  if (!Number.isInteger(bid)) return "not a whole number";
  if (capacityLeft < order.size) return "not enough capacity";
  if (bid <= COST_PER_UNIT * order.size) return "at or below cost";
  if (bid > order.ceiling) return "above the ceiling";
  return null;
}

export function explainOrder(row) {
  const a = row.bidA === null ? "pass" : String(row.bidA);
  const b = row.bidB === null ? "pass" : String(row.bidB);
  if (row.winner === null) {
    return `No valid bid (A ${a}: ${row.problemA}; B ${b}: ${row.problemB}) — order goes to nobody.`;
  }
  const winBid = row.winner === "A" ? row.bidA : row.bidB;
  const loseBid = row.winner === "A" ? row.bidB : row.bidA;
  const loseProblem = row.winner === "A" ? row.problemB : row.problemA;
  if (row.bidA !== null && row.bidA === row.bidB && !row.problemA && !row.problemB) {
    return `Equal bids ${a} = ${b} — fixed seat priority ${SEAT_PRIORITY} wins. Profit ${winBid} - cost ${row.cost} = ${row.profit}.`;
  }
  if (loseProblem) {
    return `Seat ${row.winner} bid ${winBid} is the only valid bid (other side: ${loseProblem}). Profit ${winBid} - cost ${row.cost} = ${row.profit}.`;
  }
  return `Seat ${row.winner} bid ${winBid} beats ${loseBid}: lowest valid bid wins. Profit ${winBid} - cost ${row.cost} = ${row.profit}.`;
}

function playOnce(orders, botSeatA, botSeatB, seed, playing) {
  let capA = START_CAPACITY;
  let capB = START_CAPACITY;
  let scoreA = 0;
  let scoreB = 0;
  const rows = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const view = (capacityLeft, score, seat) => ({
      seed, playing, seat,
      orderIndex: order.index,
      ordersLeft: ORDERS_PER_DUEL - order.index,
      size: order.size, ceiling: order.ceiling, cost,
      capacityLeft, score,
    });
    const bidA = botSeatA.bid(view(capA, scoreA, "A"));
    const bidB = botSeatB.bid(view(capB, scoreB, "B"));
    const problemA = bidProblem(bidA, order, capA);
    const problemB = bidProblem(bidB, order, capB);
    let winner = null;
    if (!problemA && !problemB) winner = bidA <= bidB ? "A" : "B";
    else if (!problemA) winner = "A";
    else if (!problemB) winner = "B";
    let profit = 0;
    if (winner === "A") { profit = bidA - cost; capA -= order.size; scoreA += profit; }
    if (winner === "B") { profit = bidB - cost; capB -= order.size; scoreB += profit; }
    const row = {
      playing, index: order.index, size: order.size, ceiling: order.ceiling, cost,
      bidA: bidA ?? null, bidB: bidB ?? null, problemA, problemB,
      winner, profit, capA, capB, scoreA, scoreB,
    };
    row.reason = explainOrder(row);
    rows.push(row);
  }
  return { playing, seatA: botSeatA.name, seatB: botSeatB.name, rows, scoreA, scoreB };
}

export function runDuel(botA, botB, seed) {
  const orders = createOrdersFromSeed(seed);
  const first = playOnce(orders, botA, botB, seed, 1);
  const second = playOnce(orders, botB, botA, seed, 2);
  const totalA = first.scoreA + second.scoreB;
  const totalB = first.scoreB + second.scoreA;
  const log = {
    game: "BotArena", version: 1, seed: String(seed),
    botA: botA.name, botB: botB.name,
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, seatPriority: SEAT_PRIORITY },
    orders, playings: [first, second], totalA, totalB,
    winner: totalA === totalB ? "draw" : totalA > totalB ? botA.name : botB.name,
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 3735928559 >>> 0;
  let h2 = 1103547991 >>> 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

export function runRoundRobin(bots, seedPrefix) {
  const table = new Map(bots.map((b) => [b.name, {
    name: b.name, played: 0, won: 0, drawn: 0, lost: 0, points: 0, scoreFor: 0,
  }]));
  const matches = [];
  let n = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      n += 1;
      const seed = `${seedPrefix}-${String(n).padStart(2, "0")}`;
      const log = runDuel(bots[i], bots[j], seed);
      matches.push({ seed, a: bots[i].name, b: bots[j].name, totalA: log.totalA, totalB: log.totalB, winner: log.winner, hash: log.hash });
      const ta = table.get(bots[i].name);
      const tb = table.get(bots[j].name);
      ta.played += 1; tb.played += 1;
      ta.scoreFor += log.totalA; tb.scoreFor += log.totalB;
      if (log.winner === "draw") { ta.drawn += 1; tb.drawn += 1; ta.points += 1; tb.points += 1; }
      else if (log.winner === bots[i].name) { ta.won += 1; tb.lost += 1; ta.points += 3; }
      else { tb.won += 1; ta.lost += 1; tb.points += 3; }
    }
  }
  const standings = [...table.values()]
    .map((r) => ({ ...r, average: r.played ? r.scoreFor / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.average - x.average || x.name.localeCompare(y.name));
  return { standings, matches };
}

export function compareBotVersions(botX, botY, opponents, seeds) {
  const rows = [];
  const changedOrders = [];
  opponents.forEach((opponent, k) => {
    const seed = seeds[k % seeds.length];
    const logX = runDuel(botX, opponent, seed);
    const logY = runDuel(botY, opponent, seed);
    rows.push({
      opponent: opponent.name, seed,
      xScore: logX.totalA, xAgainst: logX.totalB, xResult: resultWord(logX.totalA, logX.totalB),
      yScore: logY.totalA, yAgainst: logY.totalB, yResult: resultWord(logY.totalA, logY.totalB),
      scoreDiff: logY.totalA - logX.totalA,
    });
    for (let p = 0; p < 2; p++) {
      for (let i = 0; i < ORDERS_PER_DUEL; i++) {
        const rx = logX.playings[p].rows[i];
        const ry = logY.playings[p].rows[i];
        const sideX = p === 0 ? "A" : "B";
        const wonX = rx.winner === sideX ? "version" : rx.winner === null ? "nobody" : "opponent";
        const wonY = ry.winner === sideX ? "version" : ry.winner === null ? "nobody" : "opponent";
        if (wonX !== wonY) {
          changedOrders.push({
            opponent: opponent.name, seed, playing: p + 1, index: i + 1,
            size: rx.size, ceiling: rx.ceiling,
            xBid: p === 0 ? rx.bidA : rx.bidB, yBid: p === 0 ? ry.bidA : ry.bidB,
            xOutcome: wonX, yOutcome: wonY,
          });
        }
      }
    }
  });
  return { rows, changedOrders };
}

function resultWord(forScore, againstScore) {
  return forScore > againstScore ? "WIN" : forScore < againstScore ? "LOSS" : "DRAW";
}
