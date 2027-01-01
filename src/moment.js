// How big a moment is this? Everything the gallery does hangs on it: how many have come, how worked up they are, how many have a
// phone out, and what a putt going in is worth to them. A quiet round on your own gets a few people and a bit of clapping; a roar
// has to be earned by something that matters.
import { standings, cupAt } from './field.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** What kind of day it is, 0 to 1. (Which of them each tournament is: CUPS in field.js.) */
export const EVENTS = { casual: 0.04, club: 0.2, regular: 0.45, big: 0.65, major: 0.9 };

/**
 * event: one of those. round of rounds, hole (from 0) of holes: how far on it all is.
 * back: shots behind the leader (less than 0: ahead by that many); null if there's nobody to beat.
 * fame: how well known you are, 0 to 1. rival: how much of a rival is right there with you, 0 to 1 (two of the greatest ever: 1).
 * form: how well you've been playing today, 0 to 1.
 * Gives { size: how many come, heat: how much it means to them, late, chase }, all 0 to 1.
 */
export function momentOf({ event = 'casual', round = 1, rounds = 1, hole = 0, holes = 18, back = null, fame = 0, rival = 0, form = 0 }) {
  const stage = EVENTS[event] ?? EVENTS.casual;
  const late = clamp((round - 1 + hole / Math.max(1, holes - 1)) / rounds, 0, 1) ** 2;
  // (right in it: level or a shot or two back. Miles ahead there's less to be nervous about)
  const chase = back == null ? 0 : back >= 0 ? Math.exp(-((back / 3) ** 2)) : Math.max(0.55, 1 + back * 0.09);
  const x = stage * (0.3 + 0.5 * fame + late * (0.25 + 0.65 * chase + 0.7 * rival * chase)) + form * 0.2;
  const heat = 0.12 + 0.1 * form + stage * (0.12 + 0.13 * chase + 0.95 * late * chase) + 0.35 * rival * late * chase * stage;
  return { size: 1 - Math.exp(-1.75 * x), heat: clamp(heat, 0, 1), late, chase };
}

/** The best anyone else is doing, next to you: shots you're behind (less than 0: ahead). */
function gap(rows) {
  const me = rows.find((q) => q.i === null);
  const best = Math.min(...rows.filter((q) => q.i !== null && q.place != null).map((q) => q.score));
  return Number.isFinite(best) ? me.score - best : 0;
}
/** In the tournament, as it stands. won: how many you've won before (that's what makes a name). */
export function cupMoment(T, holes, { won = 0, form = 0 } = {}) {
  const rows = standings(T, holes);
  const me = rows.find((q) => q.i === null);
  const back = T.scores.length || T.round > 1 ? gap(rows) : 1;
  const mate = T.partner != null && rows.find((q) => q.i === T.partner);
  // (whoever you're out with, if the two of you are fighting it out)
  const rival = mate && T.scores.length > 1 && Math.abs(mate.score - me.score) <= 2 && back <= 3 ? Math.max(0.6, T.rival || 0) - 0.15 * Math.abs(mate.score - me.score) : 0;
  return momentOf({ event: T.event || cupAt(T).event, round: T.round || 1, rounds: T.rounds || 1, hole: T.scores.length, holes: holes.length, back, fame: T.fame ?? clamp(0.12 * won, 0, 0.85), rival, form });
}

/**
 * What going in for `score` here would do: { win: that's the tournament, lead: into the lead with it }. And for one that's just
 * missed: { gone: that would have won it }.
 */
export function stakes(T, holes, score, missed = false) {
  const n = T.scores.length;
  if (n >= holes.length) return {};
  const first = (s) => standings({ ...T, scores: [...T.scores, s] }, holes).find((q) => q.i === null).place === 1;
  const was = standings(T, holes).find((q) => q.i === null).place === 1; // (this makes the field up, if it's not been yet)
  const last = n === holes.length - 1 && (T.round || 1) >= (T.rounds || 1);
  if (missed) return { gone: last && first(score) && !first(score + 1) };
  return { win: last && first(score), lead: !last && (n > 2 || T.round > 1) && !was && first(score) };
}

/** How good a hole that was, whoever's watching: 0 to 1 and a bit. */
export function worth({ strokes, over, putt, from }) {
  const ft = from * 3;
  if (strokes === 1) return 1.35;
  if (over <= -3) return 1.3;
  const q = over === -2 ? 0.8 : over === -1 ? 0.45 : over === 0 ? 0.2 : over === 1 ? 0.1 : 0.05;
  return q + (!putt && from > 9 ? 0.28 : 0) + (putt ? clamp((ft - 10) / 40, 0, 1) * 0.28 : 0);
}
