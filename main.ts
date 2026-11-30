// P3 final candidate (rubiks-cube-solver-01): the P1 two-phase driver (Phase A
// incumbent + Phase B four frames: original, inverse, AXIS_R, AXIS_F) plus a
// Phase C word optimizer: sliding-window replacement by the full 3x3 cubie
// transform (see opt.mjs). The optimizer is shorten-only, windows 4..8, applied
// to each case's best word after Phase B; a replacement is kept only if the
// whole word still replays to solved on the original cube.
//
// Measured (2026-11-30, practice + design-1 + design-2, official scorer):
// the optimizer shortens 1 word in 30 cases (design-1 i003, 19 -> 18,
// +6,479); everywhere else it changes nothing. It is kept because it is cheap
// (dict build ~0.2 s once, optimizer ~0.5 s per set) and strictly non-harming:
// every replacement preserves the full transform and is replay-verified.
// Larger windows (9,10), platform moves, growth moves and the solver-as-
// optimizer (W3) were all measured and gave no further gain on the best words;
// they are NOT included (see work-p3/LOG.md).
//
// Everything is budgeted by counted work (search nodes, dict/optimizer
// expansions), never by the clock, so two runs write byte-identical outputs.
// No network, no files outside /input and /output.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { invertCube, invertMoves } from './inv.mjs';
import { AXIS_R, AXIS_F, solveConjugated } from './axis.mjs';
import { buildDict, optimizeWord } from './opt.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Total search-node budget for the whole run (tables excluded). Local single-core
// calibration: 300M nodes run in ~15 s wall including table build, leaving a 4x
// margin under the 60 s limit.
const TOTAL_NODES = 300000000;
const INCUMBENT_CAP = 5000000;
const INCUMBENT_RETRY = 50000000;
const SOLVE_OPTS = { first: false, dedup: 'stateface', boundPrune: true };
// Optimizer budget (counted expansions; measured use is ~35k per 10-case set).
const OPT_BUDGET = 1000000;

initTables();
const cubes = [];
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  cubes.push({ id, cube, moves: null });
}

// Phase A: incumbent for every cube.
let spent = 0;
for (const c of cubes) {
  let r = solve(c.cube, { maxLength: 22, nodes: INCUMBENT_CAP, first: true });
  spent += r.nodes;
  if (r.moves === null) {
    r = solve(c.cube, { maxLength: 22, nodes: INCUMBENT_RETRY, first: true });
    spent += r.nodes;
  }
  if (r.moves === null) {
    // Last resort: first solution of the inverse cube, mapped back and verified.
    const inv = invertCube(c.cube);
    const r2 = solve(inv, { maxLength: 22, nodes: INCUMBENT_RETRY, first: true });
    spent += r2.nodes;
    if (r2.moves !== null) {
      const back = invertMoves(r2.moves);
      if (c.cube.clone().apply(back).isSolved()) r = { moves: back };
    }
  }
  c.moves = r.moves === null ? [] : r.moves;
}

// Phase B: remaining budget, equal split over 4 frames per cube.
const perFrame = Math.max(0, Math.floor((TOTAL_NODES - spent) / (cubes.length * 4)));
for (const c of cubes) {
  const cInv = invertCube(c.cube);
  const attempts = [
    () => solve(c.cube, { maxLength: 22, nodes: perFrame, ...SOLVE_OPTS }).moves,
    () => {
      const r = solve(cInv, { maxLength: 22, nodes: perFrame, ...SOLVE_OPTS });
      return r.moves === null ? null : invertMoves(r.moves);
    },
    () => solveConjugated(c.cube, AXIS_R, (cc) => solve(cc, { maxLength: 22, nodes: perFrame, ...SOLVE_OPTS }).moves),
    () => solveConjugated(c.cube, AXIS_F, (cc) => solve(cc, { maxLength: 22, nodes: perFrame, ...SOLVE_OPTS }).moves),
  ];
  for (const run of attempts) {
    const moves = run();
    if (moves !== null && moves.length < c.moves.length && c.cube.clone().apply(moves).isSolved()) {
      c.moves = moves;
    }
  }
}

// Phase C: word optimization (shorten-only, windows 4..8) on each best word.
// The dictionary holds all canonical words of length <= 4 (~43k states, ~0.2 s
// build, ~20 MB); longer replacements come from meet-in-the-middle (x <= 4 from
// the dict, z enumerated), which is complete for the same maxLen (see opt.mjs).
// A shorter word is kept only if it replays to solved on the original cube.
// D5 was measured first (identical scores) but cost ~250 MB of RSS; D4 keeps
// the same coverage at ~1/12 the memory.
const { dict } = buildDict(4);
const optStats = { expansions: 0, lookups: 0, budget: OPT_BUDGET };
for (const c of cubes) {
  const r = optimizeWord(c.moves, { dict, dictMax: 4, windows: [4, 5, 6, 7, 8], passes: 4, stats: optStats });
  if (r.moves.length < c.moves.length && c.cube.clone().apply(r.moves).isSolved()) {
    c.moves = r.moves;
  }
}

for (const c of cubes) {
  mkdirSync(join(O, c.id), { recursive: true });
  writeFileSync(join(O, c.id, 'solution.txt'), c.moves.map(moveName).join(' ') + '\n');
}
