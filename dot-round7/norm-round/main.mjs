import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {applyFace,MOVES,SOLVED} from './cube.mjs';
import {init} from './solver.mjs';
import {portfolio} from './portfolio.mjs';
import {portfolio as fallback} from '../frames-variant/portfolio.mjs';

const roots=[process.env.MAKEFUN_INPUT_DIR??'/input',process.env.MAKEFUN_OUTPUT_DIR??'/output'];
const [input,output]=roots;
const strategy=process.env.DOT_STRATEGY??'norm8';
const budget=+(process.env.DOT_NODES??400_000_000);
const endpoints=+(process.env.DOT_ENDPOINTS??65_000);
init();
for(const id of readdirSync(input).filter(s=>/^i\d+$/.test(s)).sort()){
  const face=readFileSync(join(input,id,'cube.txt'),'utf8').trim();
  let r=portfolio(face,strategy,{budget,endpoints,extraBudget:+(process.env.EXTRA_NODES??100_000_000),extraEndpoints:+(process.env.EXTRA_ENDPOINTS??30_000)});
  if (!r.moves) r=fallback(face,'axesInverse',{budget:90_000_000,endpoints:5000});
  if(!r.moves||applyFace(face,r.moves)!==SOLVED)throw Error('no verified solution '+id);
  mkdirSync(join(output,id),{recursive:true});
  writeFileSync(join(output,id,'solution.txt'),r.moves.map(m=>MOVES[m]).join(' ')+'\n','utf8');
  console.log(id,r.moves.length,r.visited);
}
