import assert from 'node:assert/strict';
import {axisNormalize, initJoin} from './join.mjs';
import {applyFace, SOLVED, undoWord} from './norm-round/cube.mjs';

for (let i = 0; i < 512; i++) {
  const word = Array.from({length: i % 53 + 1}, (_, j) =>
    (i * 19 + j * j * 37 + (i ^ (23 * j)) * 7) % 18);
  const reduced = axisNormalize(word);
  assert.ok(reduced.length <= word.length);
  assert.equal(applyFace(SOLVED, reduced), applyFace(SOLVED, word));
}
const J = initJoin({depth: 4, variants: 2});
for (const [tail, center, prefix] of [
  [[3, 6], [1, 4, 9, 13], [8, 16, 1]],
  [[17, 12], [0, 7, 9, 10, 16], [14, 3, 13]],
  [[6, 11], [1, 7, 4, 13], [8, 6, 3]],
]) {
  // Construct x = inv(tail) * center * prefix. Center contains G1 moves only.
  const face = applyFace(SOLVED, [...undoWord(tail), ...center, ...prefix]);
  const {moves} = J.run(face, null, {tailDepth: 3, maxLength: 16, comb: true});
  assert.ok(moves);
  assert.equal(applyFace(face, moves), SOLVED);
}
console.log('512 normalization and 3 subgroup join cases passed.');
