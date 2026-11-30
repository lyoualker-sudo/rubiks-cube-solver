// Six-frame two-phase + word optimizer for rubiks-cube-solver-01.
// Search is Kociemba two-phase (kit two-phase 1.0.0 / cubejs 1.3.2, MIT; see
// NOTICE), with endpoint dedup and bound pruning, run on the three two-phase
// axes (U/D, R/L, F/B) and on the inverse cube — six frames. A first solution
// is taken as incumbent, then a fixed node budget looks for strictly shorter
// words (never the clock). Finally a shorten-only sliding-window optimizer
// (windows 4..8, dictionary of length <= 4 plus meet-in-the-middle) rewrites
// each best word if a shorter equivalent full-cubie transform is found and
// replays to solved. Two executions write the same files.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { invertCube, invertMoves } from './inv.mjs';
import { AXIS_R, AXIS_F, solveConjugated } from './axis.mjs';
import { buildDict, optimizeWord } from './opt.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Counted work only. 450M nodes + dict/optimizer is expected well under 60 s
// on one core (local calibration target ~25–35 s including table build).
const TOTAL_NODES = 450000000;
const INCUMBENT_CAP = 5000000;
const INCUMBENT_RETRY = 50000000;
const SOLVE_OPTS = { first: false, dedup: 'stateface', boundPrune: true };
const OPT_BUDGET = 1000000;

initTables();

type Case = { id: string; cube: Cube; moves: number[] };

const cubes: Case[] = [];
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  cubes.push({ id, cube, moves: [] });
}

function shorter(cur: number[], cand: number[] | null | undefined, cube: Cube): number[] {
  if (!cand || cand.length >= cur.length) return cur;
  if (!cube.clone().apply(cand).isSolved()) return cur;
  return cand;
}

// Phase A: a first solution on the unrotated cube (house baseline always finds one at 22).
let spent = 0;
for (const c of cubes) {
  let r = solve(c.cube, { maxLength: 22, nodes: INCUMBENT_CAP, first: true });
  spent += r.nodes;
  if (r.moves === null) {
    r = solve(c.cube, { maxLength: 22, nodes: INCUMBENT_RETRY, first: true });
    spent += r.nodes;
  }
  if (r.moves === null) {
    const r2 = solve(invertCube(c.cube), { maxLength: 22, nodes: INCUMBENT_RETRY, first: true });
    spent += r2.nodes;
    if (r2.moves !== null) {
      const back = invertMoves(r2.moves);
      if (c.cube.clone().apply(back).isSolved()) r = { ...r2, moves: back };
    }
  }
  if (r.moves === null) throw new Error(`${c.id}: no incumbent of length 22`);
  c.moves = r.moves;
}

// Phase B: remaining budget, equal split over 6 frames per cube.
const perFrame = Math.max(0, Math.floor((TOTAL_NODES - spent) / (cubes.length * 6)));
for (const c of cubes) {
  const cap = () => Math.max(0, c.moves.length - 1);
  const run = (fn: () => number[] | null) => {
    if (cap() < 0) return;
    const moves = fn();
    c.moves = shorter(c.moves, moves, c.cube);
  };
  const opts = () => ({ maxLength: cap(), nodes: perFrame, ...SOLVE_OPTS });
  run(() => solve(c.cube, opts()).moves);
  run(() => {
    const r = solve(invertCube(c.cube), opts());
    return r.moves === null ? null : invertMoves(r.moves);
  });
  run(() => solveConjugated(c.cube, AXIS_R, (cc) => solve(cc, opts()).moves));
  run(() => {
    const mapped = solveConjugated(invertCube(c.cube), AXIS_R, (cc) => solve(cc, opts()).moves);
    return mapped === null ? null : invertMoves(mapped);
  });
  run(() => solveConjugated(c.cube, AXIS_F, (cc) => solve(cc, opts()).moves));
  run(() => {
    const mapped = solveConjugated(invertCube(c.cube), AXIS_F, (cc) => solve(cc, opts()).moves);
    return mapped === null ? null : invertMoves(mapped);
  });
}

// Phase C: shorten-only word optimizer, windows 4..8, dict length <= 4.
const { dict } = buildDict(4);
const optStats = { expansions: 0, lookups: 0, budget: OPT_BUDGET };
for (const c of cubes) {
  const r = optimizeWord(c.moves, { dict, dictMax: 4, windows: [4, 5, 6, 7, 8], passes: 4, stats: optStats });
  c.moves = shorter(c.moves, r.moves, c.cube);
}

for (const c of cubes) {
  mkdirSync(join(O, c.id), { recursive: true });
  writeFileSync(join(O, c.id, 'solution.txt'), c.moves.map(moveName).join(' ') + '\n');
}
