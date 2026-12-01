import {mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {initJoin} from './join.mjs';
import {sandwich} from './sandwich.mjs';
import {portfolio} from './norm-round/portfolio.mjs';
import {portfolio as emergency} from './frames-variant/portfolio.mjs';
import {MOVES, applyFace, SOLVED} from './norm-round/cube.mjs';

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const ids = readdirSync(input).filter(id => /^i\d+$/.test(id)).sort();
const search = ids.length ? initJoin({depth: 7, variants: 2}) : null;
const searchOptions = {tailDepth: 5, extra: 2, extraTail: 3, slack: 2, comb: true,
  maxLength: 20, maxTries: 10_000};

for (const id of ids) {
  const face = readFileSync(join(input, id, 'cube.txt'), 'utf8').trim();
  let best = search.run(face, null, searchOptions).moves;
  if (!best || best.length > 16) {
    const fallback = portfolio(face, 'norm4', {budget: 320_000_000, endpoints: 65_000,
      extraBudget: 70_000_000, extraEndpoints: 30_000}).moves;
    if (fallback && (!best || fallback.length <= best.length)) best = fallback;
  }
  if (!best) best = emergency(face, 'axesInverse', {budget: 90_000_000, endpoints: 5000}).moves;
  if (!best || best.length >= 18) {
    best = sandwich(face, best, {tailDepth: 4, lengthCount: 5, maxNodes: 64_000_000}).moves;
  }
  if (!best || applyFace(face, best) !== SOLVED) throw Error('No valid solution for ' + id);
  const dest = join(output, id);
  mkdirSync(dest, {recursive: true});
  writeFileSync(join(dest, 'solution.txt'), best.map(m => MOVES[m]).join(' ') + '\n');
}
