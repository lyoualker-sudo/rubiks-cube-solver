// Word optimizer for rubiks-cube-solver-01 (P3): sliding-window replacement by the
// FULL 3x3 cubie transform (cp/co/ep/eo), keyed by the facelet string of the cube
// the window produces from solved. A replacement is valid iff it yields the same
// facelet state, i.e. the same full transformation -- never a partial (corners-only
// or edges-only) key. No 2x2 relations are used anywhere: every candidate is built
// from the 18 HTM generators and verified by full replay on the original cube.
//
// Two mechanisms:
//   D5: a global dictionary of all canonical words of length <= 5 (about 557k
//       words), mapping state -> shortest word. A window of length k is replaced
//       directly when the dictionary holds a shorter word for its state.
//   MITM: for longer windows, meet in the middle: x (length <= 5, from the dict)
//       followed by z^-1, where z is enumerated from the window's target state.
//       state(x) = target * z  =>  x * z^-1 has the same transform as the window.
//       z is enumerated by DFS with the same canonical move restrictions.
// All budgeting is by counted expansions/lookups, never by the clock, so the
// optimizer is deterministic: same input -> same output.
import { Cube } from './cube.mjs';

const INV_POWER = [2, 1, 0]; // power 0 <-> 2, 1 stays
export const invMove = (m) => m - (m % 3) + INV_POWER[m % 3];
export function invertWord(moves) {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) out[i] = invMove(moves[moves.length - 1 - i]);
  return out;
}

/** Canonical next faces after face `last` (6 = start): no face twice running, and
 * opposite faces only in the order U D, R L, F B (same restriction as the kit's
 * two-phase solver). This only prunes the enumeration; a joined word that breaks
 * it at the junction is still a valid replacement. */
function nextFaces(last) {
  const out = [];
  for (let f = 0; f < 6; f++) if (last === 6 || (f !== last && f !== last - 3)) out.push(f);
  return out;
}

export const sameWord = (a, b) => a.length === b.length && a.every((m, i) => m === b[i]);

/** Merge adjacent same-face turns (powers add mod 4). One left-to-right stack pass. */
export function normalize(moves) {
  const out = [];
  for (const m of moves) {
    const f = (m / 3) | 0;
    const p = m % 3;
    const top = out.length - 1;
    if (top >= 0 && ((out[top] / 3) | 0) === f) {
      const q = (out[top] % 3 + p + 2) % 4; // total quarter turns mod 4
      if (q === 0) out.pop();
      else out[top] = f * 3 + (q - 1);
    } else {
      out.push(m);
    }
  }
  return out;
}

/**
 * Build the dictionary: every canonical word of length <= maxLen, keyed by the
 * facelet string of the state it produces from solved, value the shortest word
 * for that state. Enumeration is by increasing length, so the first word stored
 * for a state is a shortest one. Returns {dict, built} where built counts the
 * DFS nodes visited (the build cost, for the log).
 */
export function buildDict(maxLen) {
  const dict = new Map();
  const cube = new Cube();
  const word = [];
  let built = 0;
  const put = () => {
    built++;
    const key = cube.toFacelets();
    if (!dict.has(key)) dict.set(key, word.slice());
  };
  const dfs = (depth, target, last) => {
    if (depth === target) {
      put();
      return;
    }
    for (const f of nextFaces(last)) {
      for (let p = 0; p < 3; p++) {
        const m = f * 3 + p;
        cube.turn(m);
        word.push(m);
        dfs(depth + 1, target, f);
        word.pop();
        cube.turn(invMove(m));
      }
    }
  };
  for (let L = 0; L <= maxLen; L++) dfs(0, L, 6);
  return { dict, built };
}

/**
 * Shortest word equal to `window` (same full transform) with length <= maxLen,
 * or null. Uses the dictionary (words <= dictMaxLen) directly, plus MITM
 * (x <= dictMaxLen from the dictionary, z enumerated from the target state)
 * for the rest. `stats` counts lookups/expansions and enforces `stats.budget`
 * (expansions only; the dict itself is built once and shared). Deterministic:
 * fixed enumeration order, first best kept (ties keep the earliest found).
 * Complete: any word of length <= maxLen with this transform is found (see
 * LOG.md for the argument); dictMaxLen only shifts work between the dict and
 * the z-enumeration.
 */
export function shortestEquivalent(window, dict, stats, maxLen, dictMaxLen = 5) {
  const k = window.length;
  if (maxLen >= k) maxLen = k; // never return the window itself as an "improvement"
  const target = new Cube().apply(window);
  let best = null;
  const consider = (cand) => {
    if (cand !== null && cand.length <= maxLen && (best === null || cand.length < best.length)) best = cand;
  };
  stats.lookups++;
  const d = dict.get(target.toFacelets());
  if (d !== undefined) consider(d);
  // MITM: total <= maxLen, x <= dictMaxLen (from dict), z <= maxLen - dictMaxLen.
  const b = maxLen - dictMaxLen;
  if (b >= 1 && stats.expansions < stats.budget) {
    const cube = target.clone();
    const z = [];
    const dfsZ = (depth, last) => {
      if (stats.expansions >= stats.budget) return;
      stats.expansions++;
      stats.lookups++;
      const x = dict.get(cube.toFacelets());
      if (x !== undefined && x.length <= dictMaxLen) {
        const cand = x.concat(invertWord(z));
        if (cand.length <= maxLen) consider(cand);
      }
      if (depth === b) return;
      for (const f of nextFaces(last)) {
        for (let p = 0; p < 3; p++) {
          const m = f * 3 + p;
          cube.turn(m);
          z.push(m);
          dfsZ(depth + 1, f);
          z.pop();
          cube.turn(invMove(m));
          if (stats.expansions >= stats.budget) return;
        }
      }
    };
    dfsZ(0, 6);
  }
  return best;
}

/**
 * First word of exactly length `len` with the same transform as `window`
 * (or null). Used for growth moves: the shortest equivalent is never longer
 * than the window, so a longer equivalent must be searched for explicitly.
 * MITM: x (<=5, from the dict) followed by z^-1, |x|+|z| == len. Deterministic
 * (fixed DFS order, first hit kept).
 */
export function anyEquivalent(window, dict, stats, len, dictMaxLen = 5) {
  const k = window.length;
  if (len <= k || len > dictMaxLen + 4) return null; // growth only; MITM range x<=dictMaxLen, z<=4
  const target = new Cube().apply(window);
  const b = len - dictMaxLen;
  const cube = target.clone();
  const z = [];
  let found = null;
  const dfsZ = (depth, last) => {
    if (found !== null || stats.expansions >= stats.budget) return;
    stats.expansions++;
    stats.lookups++;
    const x = dict.get(cube.toFacelets());
    if (x !== undefined && x.length + depth === len) {
      found = x.concat(invertWord(z));
      return;
    }
    if (depth === b) return;
    for (const f of nextFaces(last)) {
      for (let p = 0; p < 3; p++) {
        const m = f * 3 + p;
        cube.turn(m);
        z.push(m);
        dfsZ(depth + 1, f);
        z.pop();
        cube.turn(invMove(m));
        if (found !== null || stats.expansions >= stats.budget) return;
      }
    }
  };
  dfsZ(0, 6);
  return found;
}

/**
 * Optimize one solution word by sliding-window replacement.
 * opts: { dict, windows:[k...], passes, platform:boolean, growth:boolean,
 *         stats:{expansions,lookups,budget}, maxPlatformMoves }
 * - shorten passes: accept only strictly shorter replacements; sweep until a
 *   full sweep shortens nothing (max `passes` sweeps).
 * - platform: after shorten passes converge, one sweep also accepts equal-length
 *   replacements (a different word), then shorten again; at most `maxPlatformMoves`
 *   accepted per call, and a word already seen in this call is never revisited
 *   (seen-set), so no cycling. The best word seen overall is returned.
 * - growth: in the first sweep only, allow replacements of length k+1 (word may
 *   grow by at most 2 overall); afterwards shorten passes run and the best word
 *   seen overall is returned.
 * Returns { moves, stats, nShorten, nPlatform, nGrowth }.
 */
export function optimizeWord(moves, opts) {
  const { dict, windows, stats } = opts;
  const dictMax = opts.dictMax ?? 5;
  const passes = opts.passes ?? 4;
  const allowPlatform = opts.platform ?? false;
  const allowGrowth = opts.growth ?? false;
  const maxPlatformMoves = opts.maxPlatformMoves ?? 20;
  let word = normalize(moves.slice());
  let best = word.slice();
  const seen = new Set([word.join(',')]);
  let nShorten = 0;
  let nPlatform = 0;
  let nGrowth = 0;

  const sweep = (mode) => {
    // mode: 'shorten' | 'platform' | 'growth'
    let changed = false;
    for (const k of windows) {
      let guard = 0;
      for (let i = 0; i + k <= word.length; i++) {
        if (stats.expansions >= stats.budget) return changed;
        if (guard++ > 200) break; // pathological-loop guard per window size
        const win = word.slice(i, i + k);
        const maxAccept = mode === 'growth' ? k + 1 : mode === 'platform' ? k : k - 1;
        // Growth mode must search for a LONGER equivalent explicitly: the
        // shortest equivalent is never longer than the window, so
        // shortestEquivalent can never return one.
        const rep = mode === 'growth'
          ? anyEquivalent(win, dict, stats, k + 1, dictMax)
          : shortestEquivalent(win, dict, stats, maxAccept, dictMax);
        if (rep === null || sameWord(rep, win)) continue;
        const nw = normalize(word.slice(0, i).concat(rep, word.slice(i + k)));
        const key = nw.join(',');
        if (seen.has(key)) continue;
        if (mode === 'growth' && nw.length > moves.length + 2) continue;
        seen.add(key);
        if (nw.length < word.length) {
          nShorten++;
          changed = true;
        } else if (nw.length === word.length) {
          if (mode !== 'platform') continue; // equal-length only in platform mode
          nPlatform++;
          changed = true;
        } else {
          if (mode !== 'growth') continue; // longer only in growth mode
          nGrowth++;
          changed = true;
        }
        word = nw;
        if (nw.length < best.length) best = nw.slice();
        // stay at the same index: the new word at this spot may shorten further
      }
    }
    return changed;
  };

  if (allowGrowth) {
    sweep('growth');
    for (let p = 0; p < passes; p++) if (!sweep('shorten')) break;
  } else {
    for (let p = 0; p < passes; p++) if (!sweep('shorten')) break;
  }
  if (allowPlatform) {
    for (let round = 0; round < 2 && nPlatform < maxPlatformMoves; round++) {
      const before = best.length;
      sweep('platform');
      for (let p = 0; p < passes; p++) if (!sweep('shorten')) break;
      if (best.length === before) break; // platform round bought nothing
    }
  }
  return { moves: best, stats, nShorten, nPlatform, nGrowth };
}
