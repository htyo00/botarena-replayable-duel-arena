// arena-ui.js — every screen renders from the one duel engine.
import {
  runDuel, runRoundRobin, compareBotVersions, START_CAPACITY,
} from "./duel-engine.js";
import { REFERENCE_BOTS, findBotByName } from "./bot-interface-and-reference-bots.js";
import {
  exportDuelLogJson, downloadDuelLogJson, importDuelLogJson,
} from "./duel-log-export-import.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function fillBotSelect(select, chosen) {
  select.innerHTML = REFERENCE_BOTS
    .map((b) => `<option ${b.name === chosen ? "selected" : ""}>${b.name}</option>`)
    .join("");
}
fillBotSelect($("sel-a"), params.get("a") || "Marge");
fillBotSelect($("sel-b"), params.get("b") || "Taktik v2");
fillBotSelect($("rep-a"), params.get("a") || "Marge");
fillBotSelect($("rep-b"), params.get("b") || "Taktik v2");
fillBotSelect($("ver-x"), "Taktik v1");
fillBotSelect($("ver-y"), "Taktik v2");
if (params.get("seed")) { $("seed").value = params.get("seed"); $("rep-seed").value = params.get("seed"); }

// ---------- Arena ----------
let duel = null;
let step = 0; // 0..60 orders revealed
let timer = null;

function allRows(log) {
  return [...log.playings[0].rows, ...log.playings[1].rows];
}

function totalsUpTo(log, upto) {
  let totalA = 0;
  let totalB = 0;
  allRows(log).slice(0, upto).forEach((row) => {
    if (row.winner === null) return;
    const winnerName = row.winner === "A"
      ? log.playings[row.playing - 1].seatA
      : log.playings[row.playing - 1].seatB;
    if (winnerName === log.botA) totalA += row.profit; else totalB += row.profit;
  });
  return { totalA, totalB };
}

function botCardHtml(log, seat, row) {
  const playing = row ? row.playing : 1;
  const name = seat === "A" ? log.playings[playing - 1].seatA : log.playings[playing - 1].seatB;
  const bot = findBotByName(name);
  const bid = row ? (seat === "A" ? row.bidA : row.bidB) : null;
  const problem = row ? (seat === "A" ? row.problemA : row.problemB) : null;
  const cap = row ? (seat === "A" ? row.capA : row.capB) : START_CAPACITY;
  const score = row ? (seat === "A" ? row.scoreA : row.scoreB) : 0;
  const won = row && row.winner === seat;
  const bidHtml = !row
    ? `<div class="bid pass">sealed</div>`
    : bid === null
      ? `<div class="bid pass">PASS</div>`
      : `<div class="bid ${problem ? "invalid" : ""}">${bid}${won ? '<span class="win-badge">WINS +' + row.profit + "</span>" : ""}</div>`;
  return {
    won,
    html: `<div class="seat-tag">SEAT ${seat}${seat === "A" ? " · tie priority" : ""}</div>
      <div class="bot-name">${name}</div>
      <div class="bot-tag">${bot.tagline}</div>
      <div class="bid-label">SEALED BID${problem && bid !== null ? " — INVALID: " + problem : ""}</div>
      ${bidHtml}
      <div class="cap-row"><span>Capacity left</span><span>${cap} / ${START_CAPACITY}</span></div>
      <div class="cap-bar"><div class="cap-fill" style="width:${(cap / START_CAPACITY) * 100}%"></div></div>
      <div class="score-row"><span>Playing score <b>${score}</b></span></div>`,
  };
}

function renderArena() {
  const rows = allRows(duel);
  const row = step > 0 ? rows[step - 1] : null;
  const a = botCardHtml(duel, "A", row);
  const b = botCardHtml(duel, "B", row);
  $("card-a").innerHTML = a.html;
  $("card-b").innerHTML = b.html;
  $("card-a").classList.toggle("winner", !!a.won);
  $("card-b").classList.toggle("winner", !!b.won);
  const next = rows[Math.min(step, 59)];
  const shown = row || next;
  $("order-card").innerHTML = `
    <div class="order-title">DELIVERY ORDER ${shown.index} / 30 · PLAYING ${shown.playing} OF 2</div>
    <div class="order-size">${shown.size}<small> units</small></div>
    <div class="boxes">${"▣".repeat(shown.size)}${"▢".repeat(5 - shown.size)}</div>
    <div class="order-facts">price ceiling <span>${shown.ceiling}</span><br>
      cost 3 × ${shown.size} = <span>${shown.cost}</span><br>
      valid bid: <span>${shown.cost + 1}…${shown.ceiling}</span></div>`;
  const totals = totalsUpTo(duel, step);
  $("step-label").textContent = step === 0
    ? "Ready — 60 orders, seats swap after 30"
    : `Playing ${row.playing}/2 · order ${row.index}/30 · duel total ${duel.botA} ${totals.totalA} — ${totals.totalB} ${duel.botB}`;
  $("verdict").textContent = step === 0
    ? `${duel.botA} vs ${duel.botB}: press Play, or step order by order.`
    : step === 60
      ? `Duel over: ${duel.botA} ${duel.totalA} — ${duel.totalB} ${duel.botB} · ${duel.winner === "draw" ? "DRAW" : duel.winner + " WINS THE DUEL"}`
      : row.reason;
  $("arena-seed-hash").textContent = `seed ${duel.seed} · log #${duel.hash}`;
  $("dots").innerHTML = rows.map((r, i) =>
    `<div class="dot ${i < step ? (r.winner === "A" ? "a" : r.winner === "B" ? "b" : "none") : ""} ${i === step - 1 ? "now" : ""}"></div>`).join("");
}

function newDuel() {
  stopPlay();
  duel = runDuel(findBotByName($("sel-a").value), findBotByName($("sel-b").value), $("seed").value.trim() || "ARENA-4");
  step = Math.max(0, Math.min(60, Number(params.get("step") || 46)));
  renderArena();
}
function stopPlay() {
  if (timer) clearInterval(timer);
  timer = null;
  $("btn-play").textContent = "▶ Play";
}
$("btn-new").onclick = () => { params.delete("step"); newDuel(); };
$("btn-fwd").onclick = () => { stopPlay(); step = Math.min(60, step + 1); renderArena(); };
$("btn-back").onclick = () => { stopPlay(); step = Math.max(0, step - 1); renderArena(); };
$("btn-play").onclick = () => {
  if (timer) { stopPlay(); return; }
  if (step >= 60) step = 0;
  $("btn-play").textContent = "⏸ Pause";
  timer = setInterval(() => {
    step += 1;
    renderArena();
    if (step >= 60) stopPlay();
  }, 650);
};

// ---------- Replay ----------
let replay = null;
let replayStep = 46;

function renderReplay() {
  const rows = allRows(replay);
  const row = rows[replayStep - 1];
  $("rep-range").value = replayStep;
  $("rep-label").textContent = `Playing ${row.playing}/2 · order ${row.index}/30`;
  $("rep-seed-hash").textContent = `seed ${replay.seed} · log #${replay.hash}`;
  $("rep-verdict").textContent = `Why: ${row.reason}`;
  $("rep-table").innerHTML =
    "<tr><th>Play</th><th>#</th><th>Size</th><th>Ceil</th><th>Cost</th><th>Bid A</th><th>Bid B</th><th>Winner</th><th>Cap A/B</th><th>Score A–B</th></tr>" +
    rows.map((r, i) => `<tr class="${i === replayStep - 1 ? "now" : ""}" data-i="${i}">
      <td>${r.playing}</td><td>${r.index}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.cost}</td>
      <td>${r.bidA ?? "pass"}</td><td>${r.bidB ?? "pass"}</td>
      <td>${r.winner === null ? "nobody" : r.winner === "A" ? replay.playings[r.playing - 1].seatA : replay.playings[r.playing - 1].seatB}</td>
      <td>${r.capA}/${r.capB}</td><td>${r.scoreA}–${r.scoreB}</td></tr>`).join("");
  document.querySelectorAll("#rep-table tr[data-i]").forEach((tr) => {
    tr.onclick = () => { replayStep = Number(tr.dataset.i) + 1; renderReplay(); };
  });
  const now = document.querySelector("#rep-table tr.now");
  if (now) now.scrollIntoView({ block: "center" });
  $("rep-side").innerHTML = `
    <b>${replay.botA} ${replay.totalA} — ${replay.totalB} ${replay.botB}</b><br>
    ${replay.winner === "draw" ? "Drawn duel." : replay.winner + " wins the duel."}<br><br>
    Playing 1: ${replay.playings[0].seatA} (A) ${replay.playings[0].scoreA} —
    ${replay.playings[0].scoreB} ${replay.playings[0].seatB} (B)<br>
    Playing 2, seats swapped: ${replay.playings[1].seatA} (A) ${replay.playings[1].scoreA} —
    ${replay.playings[1].scoreB} ${replay.playings[1].seatB} (B)<br><br>
    Same seed + same bots always rebuild this exact log —
    that is what the hash proves. Click any row to jump.`;
}
function loadReplay() {
  replay = runDuel(findBotByName($("rep-a").value), findBotByName($("rep-b").value), $("rep-seed").value.trim() || "ARENA-4");
  renderReplay();
}
$("rep-load").onclick = loadReplay;
$("rep-fwd").onclick = () => { replayStep = Math.min(60, replayStep + 1); renderReplay(); };
$("rep-back").onclick = () => { replayStep = Math.max(1, replayStep - 1); renderReplay(); };
$("rep-range").oninput = (e) => { replayStep = Number(e.target.value); renderReplay(); };

// ---------- Leaderboard ----------
function renderLeague() {
  const { standings, matches } = runRoundRobin(REFERENCE_BOTS, "LEAGUE");
  $("league-table").innerHTML =
    "<tr><th>#</th><th>Bot</th><th>P</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr>" +
    standings.map((s, i) => `<tr class="${i === 0 ? "first" : ""}"><td>${i + 1}</td><td>${s.name}</td>
      <td>${s.played}</td><td>${s.won}</td><td>${s.drawn}</td><td>${s.lost}</td>
      <td>${s.points}</td><td>${s.average.toFixed(1)}</td></tr>`).join("");
  $("league-matches").innerHTML =
    "<tr><th>Seed</th><th>Duel (both seat orders)</th><th>Score</th><th>Winner</th></tr>" +
    matches.map((m) => `<tr><td>${m.seed}</td><td>${m.a} vs ${m.b}</td>
      <td>${m.totalA}–${m.totalB}</td><td>${m.winner}</td></tr>`).join("");
}
$("league-export").onclick = () => { showScreen("dev"); $("dev-export").click(); };
$("league-import-btn").onclick = () => showScreen("dev");

// ---------- Version comparison ----------
function renderVersions() {
  const botX = findBotByName($("ver-x").value);
  const botY = findBotByName($("ver-y").value);
  const opponents = [findBotByName("Sprint"), findBotByName("Marge"), findBotByName("Zufall-fix")];
  const { rows, changedOrders } = compareBotVersions(botX, botY, opponents, ["CMP-1", "CMP-2", "CMP-3"]);
  const diff = rows.reduce((sum, r) => sum + r.scoreDiff, 0);
  $("ver-summary").textContent =
    `${botY.name} vs ${botX.name}: ${diff >= 0 ? "+" : ""}${diff} total score over 3 opponents`;
  $("ver-table").innerHTML =
    `<tr><th>Opponent</th><th>Seed</th><th>${botX.name} (X)</th><th>Result X</th><th>${botY.name} (Y)</th><th>Result Y</th><th>Score diff Y−X</th></tr>` +
    rows.map((r) => `<tr><td>${r.opponent}</td><td>${r.seed}</td>
      <td>${r.xScore}–${r.xAgainst}</td><td>${r.xResult}</td>
      <td>${r.yScore}–${r.yAgainst}</td><td>${r.yResult}</td>
      <td>${r.scoreDiff >= 0 ? "+" : ""}${r.scoreDiff}</td></tr>`).join("");
  $("ver-changed-title").textContent =
    `Orders where the result changed (${changedOrders.length} of 180) — X bid → Y bid`;
  $("ver-changed").innerHTML =
    "<tr><th>Opponent</th><th>Seed</th><th>Playing</th><th>Order</th><th>Size/Ceil</th><th>X bid</th><th>Y bid</th><th>Was</th><th>Now</th></tr>" +
    changedOrders.map((c) => `<tr><td>${c.opponent}</td><td>${c.seed}</td><td>${c.playing}</td>
      <td>${c.index}</td><td>${c.size} / ${c.ceiling}</td><td>${c.xBid ?? "pass"}</td><td>${c.yBid ?? "pass"}</td>
      <td>${c.xOutcome}</td><td>${c.yOutcome}</td></tr>`).join("");
}
$("ver-run").onclick = renderVersions;

// ---------- Developer ----------
$("dev-export").onclick = () => {
  $("dev-json").value = exportDuelLogJson(duel);
  $("dev-status").textContent = `Exported ${duel.botA} vs ${duel.botB}, seed ${duel.seed}, log #${duel.hash} (${$("dev-json").value.length} chars).`;
};
$("dev-download").onclick = () => downloadDuelLogJson(duel);
$("dev-import").onclick = () => {
  try {
    const log = importDuelLogJson($("dev-json").value);
    replay = log;
    replayStep = 1;
    $("rep-a").value = log.botA;
    $("rep-b").value = log.botB;
    $("rep-seed").value = log.seed;
    $("dev-status").textContent = `Imported and hash-verified: ${log.botA} vs ${log.botB}, seed ${log.seed}, log #${log.hash}. Opening replay…`;
    renderReplay();
    showScreen("replay");
  } catch (err) {
    $("dev-status").textContent = "Import refused: " + err.message;
  }
};

// ---------- Tabs ----------
function showScreen(name) {
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.screen === name));
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("on", s.id === "screen-" + name));
}
document.querySelectorAll("nav button").forEach((b) => { b.onclick = () => showScreen(b.dataset.screen); });

newDuel();
loadReplay();
renderLeague();
renderVersions();
if (params.get("screen")) showScreen(params.get("screen"));
if (params.get("rstep")) { replayStep = Math.max(1, Math.min(60, Number(params.get("rstep")))); renderReplay(); }
