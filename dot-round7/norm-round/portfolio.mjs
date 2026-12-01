import {applyFace,decode,frame,inverse,SOLVED,step,undoWord} from './cube.mjs';
import {solve} from './solver.mjs';
const axes=[[0,0],[1,1],[2,1]];
const four=[3,8,12,17], eight=[3,8,12,17,5,6,14,15];
export const strategies={core:[],extend:[],repeat:[],shift:[],norm4:[],norm8:[]};
export function normalize(word) {
  const a=[];
  for(const m of word){
    const tail=a.at(-1);
    if(tail!==undefined && ((tail/3)|0)===((m/3)|0)){
      const power=(tail%3+m%3+2)%4;
      a.pop(); if(power)a.push(((m/3)|0)*3+power-1);
    }else a.push(m);
  }
  return a;
}
export function suffixOffset(x,s) { return inverse(step(inverse(x),undoWord([s])[0])); }
export function portfolio(face,kind,options={}) {
  if(!(kind in strategies))throw new Error('unknown strategy');
  const {budget=400_000_000,endpoints=65_000,extraBudget=100_000_000,extraEndpoints=30_000,deadline=Infinity}=options;
  const views=[];
  for(const reversed of [false,true])for(const ax of axes){
    const [f, map]=frame(face,...ax);
    const x=decode(f);views.push({x:reversed?inverse(x):x,map,reversed});
  }
  const norm=kind.startsWith('norm');
  const bid=(methods,b,e,best,stop=deadline)=>{
    let visited=0,attempts=0,gains=0;
    const peak=Math.ceil(e/methods.length);
    for(const [i,{x,map,reversed,s}] of methods.entries()){
      if(visited>=b || performance.now()>=stop) break;
      const slice=Math.floor((b-visited)/(methods.length-i));
      const at=performance.now(), legStop=Number.isFinite(stop)?at+Math.max(0,(stop-at)/(methods.length-i)):stop;
      const r=solve(s===undefined?x:suffixOffset(x,s),{maxNodes:slice-1,maxEndpoints:peak,
        deadline:legStop,limit:(best?.length??31)+(s===undefined?0:norm?1:-1)});
      attempts++;visited+=r.nodes;
      if(!r.moves)continue;
      const path=s===undefined?r.moves:norm?normalize([...r.moves,s]):[...r.moves,s];
      const word=(reversed?undoWord(path):path).map(m=>map[(m/3)|0]*3+m%3);
      if(applyFace(face,word)!==SOLVED) throw Error('bad suffix replay');
      if(!best||word.length<best.length){if(best)gains++;best=word;}
    }
    return {moves:best,visited,attempts,gains};
  };
  if(kind==='extend')return bid(views,budget+extraBudget,endpoints+extraEndpoints,null);
  const now=performance.now();
  const baseStop=kind==='core'||!Number.isFinite(deadline)?deadline:now+Math.max(0,(deadline-now)*0.58);
  const r=bid(views,budget,endpoints,null,baseStop);
  if(kind==='core')return r;
  const methods=kind==='repeat'?views:[...views.flatMap(v=>four.map(s=>({...v,s}))),...(kind==='norm8'?views.flatMap(v=>eight.slice(4).map(s=>({...v,s}))):[])];
  const r2=bid(methods,extraBudget,extraEndpoints,r.moves);
  return {moves:r2.moves, visited:r.visited+r2.visited, attempts:r.attempts+r2.attempts, gains:r2.gains};
}
