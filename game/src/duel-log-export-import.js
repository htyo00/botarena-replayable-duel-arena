// duel-log-export-import.js — JSON export and import of a full duel log.
import { hashDuelLog, ORDERS_PER_DUEL } from "./duel-engine.js";

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function downloadDuelLogJson(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `botarena-${log.seed}-${log.hash}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    throw new Error("That is not valid JSON.");
  }
  if (!log || log.game !== "BotArena" || typeof log.seed !== "string") {
    throw new Error("That JSON is not a BotArena duel log.");
  }
  if (!Array.isArray(log.orders) || log.orders.length !== ORDERS_PER_DUEL) {
    throw new Error(`A duel log holds exactly ${ORDERS_PER_DUEL} orders.`);
  }
  if (!Array.isArray(log.playings) || log.playings.length !== 2) {
    throw new Error("A duel log holds two playings (seats swapped).");
  }
  const recomputed = hashDuelLog(log);
  if (log.hash !== recomputed) {
    throw new Error(`Log hash mismatch: file says ${log.hash}, contents hash to ${recomputed}.`);
  }
  return log;
}
