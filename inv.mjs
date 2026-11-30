// Inverse-cube helpers + experiment: solve the inverse cube as well and take the
// shorter of the two solutions (both verified by replay on the original cube).
import { Cube } from './cube.mjs';

/** The inverse cube: cInv * c == solved (verified empirically in the test below). */
export function invertCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[cube.cp[i]] = i;
    inv.co[cube.cp[i]] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[cube.ep[i]] = i;
    inv.eo[cube.ep[i]] = cube.eo[i]; // (2 - eo) % 2 == eo
  }
  return inv;
}

/** Invert a move list: reverse order, invert each move (quarter <-> counter-quarter). */
export function invertMoves(moves) {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    const p = m % 3;
    out[i] = m - p + (p === 0 ? 2 : p === 2 ? 0 : 1);
  }
  return out;
}

/** Self-test: inversion really inverts (c * cInv == solved and cInv * c == solved). */
export function selfTest() {
  const c = new Cube().apply([0, 4, 9, 2, 16, 7]); // arbitrary scramble
  const inv = invertCube(c);
  const t = c.clone();
  t.cornerMultiply(inv).edgeMultiply(inv);
  if (!t.isSolved()) throw new Error('invertCube self-test 1 failed: c * cInv is not solved');
  const t2 = inv.clone();
  t2.cornerMultiply(c).edgeMultiply(c);
  if (!t2.isSolved()) throw new Error('invertCube self-test 2 failed: cInv * c is not solved');
  return true;
}
