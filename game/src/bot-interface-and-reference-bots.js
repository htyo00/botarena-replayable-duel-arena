// bot-interface-and-reference-bots.js — how to write a BotArena bot.
// A bot is a plain object: { name, tagline, bid(state) -> integer bid | null }.
// state = { seed, playing, seat, orderIndex, ordersLeft, size, ceiling,
//           cost, capacityLeft, score }  (only what that bot may see)
// Return null to pass. A bid must be a whole number above cost, at or
// below the ceiling, and the bot must still hold enough capacity.
import { seededRandom } from "./duel-engine.js";

export function defineBot(name, tagline, bidFunction) {
  return { name, tagline, bid: bidFunction };
}

function clampBid(wanted, state) {
  if (state.capacityLeft < state.size) return null;
  const bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(wanted)));
  return bid > state.cost && bid <= state.ceiling ? bid : null;
}

export const botSprint = defineBot("Sprint", "bids cost+2 to win volume", (s) =>
  clampBid(s.cost + 2, s));

export const botMarge = defineBot("Marge", "bids for a fat margin", (s) =>
  clampBid(s.cost + Math.max(2, (s.ceiling - s.cost) * 0.38), s));

export const botTaktikV1 = defineBot("Taktik v1", "adapts to capacity left", (s) => {
  const pressure = s.capacityLeft / Math.max(1, s.ordersLeft + 1);
  const margin = pressure > 1.2 ? 2 : pressure > 0.7 ? 4 : 6;
  return clampBid(s.cost + margin, s);
});

export const botTaktikV2 = defineBot("Taktik v2", "v1 + ceiling-aware margin", (s) => {
  const pressure = s.capacityLeft / Math.max(1, s.ordersLeft + 1);
  const room = s.ceiling - s.cost;
  if (room <= 1) return clampBid(s.cost + 1, s);
  const share = pressure > 1.2 ? 0.18 : pressure > 0.7 ? 0.38 : 0.55;
  return clampBid(s.cost + Math.max(1, room * share), s);
});

export const botZufallFix = defineBot("Zufall-fix", "seeded pseudo-random bids", (s) => {
  const rand = seededRandom(`${s.seed}:zufall:${s.playing}:${s.orderIndex}:${s.seat}`);
  const room = s.ceiling - s.cost;
  if (room < 1) return null;
  return clampBid(s.cost + 1 + Math.floor(rand() * room), s);
});

export const botWall = defineBot("Wall", "only takes rich orders", (s) => {
  if (s.ceiling - s.cost < 5) return null;
  return clampBid(s.cost + Math.max(3, (s.ceiling - s.cost) * 0.55), s);
});

export const REFERENCE_BOTS = [
  botSprint, botMarge, botTaktikV1, botTaktikV2, botZufallFix, botWall,
];

export function findBotByName(name) {
  return REFERENCE_BOTS.find((b) => b.name === name) || REFERENCE_BOTS[0];
}
