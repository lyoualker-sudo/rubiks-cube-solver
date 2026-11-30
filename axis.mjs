// Axis conjugation: solve the cube in a rotated frame (a different pair of faces
// as the two-phase solver's special U/D axis) and map the solution back.
//
// A whole-cube rotation moves the centres, so it is NOT a cube in the kit's
// fixed-centre cubie model (Cube.fromFacelets demands the centres stay home).
// Instead the rotation is done at the facelet level and the colours are relabelled:
//   s_rot[j] = s[i]            (the sticker at facelet i moves to facelet j)
//   s2[k] = pi(s_rot[k])       (rename colours by the face map pi; centres come home)
// s2 parses as an ordinary cube: the cube as seen from the rotated frame. A move of
// face f in that frame is a move of face pi^-1(f) in the original frame.
//
// Only the axis matters (rotations about the special axis itself are automorphisms
// of the two-phase decomposition and give nothing new), so two representatives:
//   AXIS_R: (x,y,z) -> (-y,x,z), pi: R->U, U->L, L->D, D->R, F->F, B->B
//   AXIS_F: (x,y,z) -> (x,z,-y), pi: F->U, U->B, B->D, D->F, R->R, L->L
import { Cube } from './cube.mjs';

const FACES = 'URFDLB';
const NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
// facelet (face, row, col) -> 3D position, from the kit's net (row 0 is the top as
// the face is seen from outside; U's row 0 is the B side, D's row 0 is the F side).
function faceletPos(face, row, col) {
  switch (face) {
    case 'U': return [col - 1, 1, row - 1];
    case 'D': return [col - 1, -1, 1 - row];
    case 'F': return [col - 1, 1 - row, 1];
    case 'B': return [1 - col, 1 - row, -1];
    case 'R': return [1, 1 - row, 1 - col];
    case 'L': return [-1, 1 - row, col - 1];
    default: throw new Error('bad face ' + face);
  }
}
const key3 = (v) => v.join(',');
const FACELET_INDEX = new Map();
const FACELET_POS = [];
const FACELET_NORMAL = [];
for (let f = 0; f < 6; f++) {
  const face = FACES[f];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const i = 9 * f + row * 3 + col;
      FACELET_POS.push(faceletPos(face, row, col));
      FACELET_NORMAL.push(NORMAL[face]);
      FACELET_INDEX.set(key3(faceletPos(face, row, col)) + '|' + key3(NORMAL[face]), i);
    }
  }
}
const applyMat = (m, v) => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];
const invertMap = (pi) => {
  const inv = {};
  for (const f of FACES) inv[pi[f]] = f;
  return inv;
};

function rotationFromMatrix(m) {
  // facelet permutation: sticker at i moves to j
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    const p2 = applyMat(m, FACELET_POS[i]);
    const n2 = applyMat(m, FACELET_NORMAL[i]);
    const j = FACELET_INDEX.get(key3(p2) + '|' + key3(n2));
    if (j === undefined) throw new Error('rotation matrix does not permute facelets');
    perm[i] = j;
  }
  // face map: face f (normal n) -> face whose normal is M n
  const pi = {};
  for (const f of FACES) {
    const n2 = applyMat(m, NORMAL[f]);
    pi[f] = FACES.split('').find((h) => key3(NORMAL[h]) === key3(n2));
  }
  return { matrix: m, perm, pi, piInv: invertMap(pi) };
}

export const AXIS_R = rotationFromMatrix([[0, -1, 0], [1, 0, 0], [0, 0, 1]]);
export const AXIS_F = rotationFromMatrix([[1, 0, 0], [0, 0, 1], [0, -1, 0]]);

/** Rotate a facelet string by the rotation, then relabel colours by pi. */
export function rotateFrame(facelets, rot) {
  const sRot = new Array(54);
  for (let i = 0; i < 54; i++) sRot[rot.perm[i]] = facelets[i];
  return sRot.join('').split('').map((ch) => rot.pi[ch]).join('');
}

/** Map a move list through a face map (power unchanged). */
export function mapMoves(moves, pi) {
  return moves.map((m) => FACES.indexOf(pi[FACES[(m / 3) | 0]]) * 3 + (m % 3));
}

/**
 * Solve `cube` in the rotated frame and map the solution back. Returns move
 * numbers solving `cube`, or null. `solveFn` solves a Cube and returns moves|null.
 */
export function solveConjugated(cube, rot, solveFn) {
  const c2 = Cube.fromFacelets(rotateFrame(cube.toFacelets(), rot));
  if (c2 === null) throw new Error('rotated frame is not a cube');
  const sol = solveFn(c2);
  if (sol === null) return null;
  return mapMoves(sol, rot.piInv);
}

export function selfTest() {
  const solved = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
  for (const [name, rot] of [['AXIS_R', AXIS_R], ['AXIS_F', AXIS_F]]) {
    // rotating the solved cube and relabelling must give the solved cube
    if (rotateFrame(solved, rot) !== solved) throw new Error(name + ': solved cube does not map to itself');
    // face map must be a bijection with the expected images
    if (new Set(Object.values(rot.pi)).size !== 6) throw new Error(name + ': pi is not a bijection');
  }
  if (AXIS_R.pi.R !== 'U' || AXIS_R.pi.U !== 'L' || AXIS_R.pi.F !== 'F') throw new Error('AXIS_R pi wrong');
  if (AXIS_F.pi.F !== 'U' || AXIS_F.pi.U !== 'B' || AXIS_F.pi.R !== 'R') throw new Error('AXIS_F pi wrong');
  return true;
}
