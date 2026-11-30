// Multi-view two-phase 3x3x3 solver for rubiks-cube-solver-01.
// Search is Herbert Kociemba's two-phase algorithm as in the kit's two-phase 1.0.0
// (cubejs 1.3.2, MIT; see NOTICE), run over the 24 rotations of the cube and the
// inverse cube, first taking a short solution then spending a fixed node budget
// (never the clock) on shorter ones so two executions match.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, FACES, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CW = [6, 3, 0, 7, 4, 1, 8, 5, 2];
const CCW = [2, 5, 8, 1, 4, 7, 0, 3, 6];
const C2 = [8, 7, 6, 5, 4, 3, 2, 1, 0];
const I9 = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const Fidx = (f: string, n: number) => 9 * FACES.indexOf(f) + n;
const rotLocal = (rot: number) => (rot === 0 ? I9 : rot === 1 ? CW : rot === 2 ? C2 : CCW);

function makePerm(srcMap: Record<string, string>, twURFDLB: number[]) {
  const p = new Array<number>(54);
  for (let fi = 0; fi < 6; fi++) {
    const dest = FACES[fi];
    const sl = rotLocal(twURFDLB[fi]);
    const src = srcMap[dest];
    for (let i = 0; i < 9; i++) p[Fidx(dest, i)] = Fidx(src, sl[i]);
  }
  return p;
}

const yPerm = makePerm({ U: 'U', R: 'F', F: 'L', D: 'D', L: 'B', B: 'R' }, [3, 0, 0, 1, 0, 0]);
const xPerm = makePerm({ U: 'F', R: 'R', F: 'D', D: 'B', L: 'L', B: 'U' }, [0, 1, 0, 2, 3, 2]);

function compose(p: number[], q: number[]) {
  const out = new Array<number>(54);
  for (let i = 0; i < 54; i++) out[i] = q[p[i]];
  return out;
}

function applyPerm(s: string, p: number[]) {
  let t = '';
  for (let i = 0; i < 54; i++) t += s[p[i]];
  return t;
}

function relabel(s: string) {
  const map: Record<string, string> = {};
  for (let i = 0; i < 6; i++) map[s[9 * i + 4]] = FACES[i];
  let t = '';
  for (let i = 0; i < 54; i++) t += map[s[i]];
  return t;
}

function transform(s: string, p: number[]) {
  return relabel(applyPerm(s, p));
}

function classifySingle(s: string) {
  const solved = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
  if (s === solved) return -1;
  for (let m = 0; m < 18; m++) if (new Cube().turn(m).toFacelets() === s) return m;
  return null;
}

function moveMapOf(p: number[]) {
  const phi = new Int8Array(18);
  for (let m = 0; m < 18; m++) {
    const img = classifySingle(transform(new Cube().turn(m).toFacelets(), p));
    if (img == null) return null;
    phi[m] = img;
  }
  const ur = new Cube().turn(0).turn(3).toFacelets();
  const expect = new Cube().turn(phi[0]).turn(phi[3]).toFacelets();
  if (transform(ur, p) !== expect) return null;
  return phi;
}

function invertMoveMap(phi: Int8Array) {
  const inv = new Int8Array(18);
  for (let m = 0; m < 18; m++) inv[phi[m]] = m;
  return inv;
}

function invertCube(c: Cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[c.cp[i]] = i;
    inv.co[c.cp[i]] = (3 - c.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[c.ep[i]] = i;
    inv.eo[c.ep[i]] = c.eo[i];
  }
  return inv;
}

function invertMoves(moves: number[]) {
  const out = new Array<number>(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    out[i] = ((m / 3) | 0) * 3 + (2 - (m % 3));
  }
  return out;
}

type View = { p: number[]; invPhi: Int8Array };

function allViews(): View[] {
  const views: View[] = [];
  const seen = new Set<string>();
  const queue = [Array.from({ length: 54 }, (_, i) => i)];
  while (queue.length) {
    const p = queue.pop()!;
    const key = p.join(',');
    if (seen.has(key)) continue;
    const phi = moveMapOf(p);
    if (phi == null) continue;
    seen.add(key);
    views.push({ p, invPhi: invertMoveMap(phi) });
    queue.push(compose(xPerm, p), compose(yPerm, p));
  }
  if (views.length !== 24) throw new Error('expected 24 cube rotations, got ' + views.length);
  return views;
}

/** Nodes spent looking for any solution at the current cap, per view and direction. */
const NODES_FIRST = 400_000;
/** Nodes spent looking for a strictly shorter solution, per view and direction. */
const NODES_IMPROVE = 800_000;
/** Extra nodes on the identity cube and its inverse (often the cheapest deep search). */
const NODES_HOME = 6_000_000;

function consider(best: number[] | null, moves: number[] | null | undefined): number[] | null {
  if (!moves) return best;
  if (!best || moves.length < best.length) return moves;
  return best;
}

function searchView(raw: string, v: View, best: number[] | null, nodes: number, first: boolean): number[] | null {
  const cube = Cube.fromFacelets(transform(raw, v.p));
  if (cube === null) throw new Error('orientation produced no cube');
  const cap = best ? (first ? best.length : best.length - 1) : 22;
  if (cap < 0) return best;
  const r = solve(cube, { maxLength: cap, nodes, first });
  if (r.moves) best = consider(best, r.moves.map((m: number) => v.invPhi[m]));
  const cap2 = best ? (first ? best.length : best.length - 1) : 22;
  if (cap2 < 0) return best;
  const r2 = solve(invertCube(cube), { maxLength: cap2, nodes, first });
  if (r2.moves) best = consider(best, invertMoves(r2.moves).map((m: number) => v.invPhi[m]));
  return best;
}

function solveCube(raw: string, views: View[]): number[] {
  const home = views[0];
  // A first solution always exists at length 22 on the unrotated cube (house baseline).
  let best = solve(Cube.fromFacelets(raw)!, { maxLength: 22, first: true }).moves as number[] | null;
  if (!best) throw new Error('no solution of length 22');
  best = searchView(raw, home, best, NODES_HOME, false);
  for (const v of views) best = searchView(raw, v, best, NODES_FIRST, true);
  for (const v of views) best = searchView(raw, v, best, NODES_IMPROVE, false);
  if (!best) throw new Error('no solution');
  return best;
}

const views = allViews();
initTables();
for (const id of readdirSync(I).sort()) {
  const cube = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(cube, views);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
