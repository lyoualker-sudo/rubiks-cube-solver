import {applyFace,decode,frame,inverse,SOLVED,undoWord} from './cube.mjs';
import {solve} from './solver.mjs';

const frames=[[0,0],[1,1],[2,1]];
const noReverse=[[0,false],[1,false],[2,false]];
const paired=[...noReverse,...noReverse.map(([f])=>[f,true])];
export const strategies={
  single:[[0,false]],
  axes:noReverse,
  axesInverse:paired,
  staggered:[...paired,...paired.map(([f,r])=>[f,r,true])],
};
export function portfolio(face,kind,options={}) {
  const {budget=45_000_000, endpoints=2100, deadline=Infinity, incumbent=null}=options;
  const methods=strategies[kind];
  if(!methods)throw Error('no such benchmark strategy');
  let best=incumbent, visited=0, attempts=0;
  // Unused nodes carry to the next search without changing total ceiling.
  for(const [i,[index,reversed,shift]] of methods.entries()) {
    if(visited>=budget||performance.now()>=deadline)break;
    const [base,unshift]=frame(face,0,shift?2:0);
    const [f,mapping]=frame(base,...frames[index]);
    const map=mapping.map(i=>unshift[i]);
    let x=decode(f);
    if(reversed)x=inverse(x);
    const left=methods.length-i;
    const slice=Math.floor((budget-visited)/left);
    const r=solve(x,{maxNodes:slice-1,maxEndpoints:Math.ceil(endpoints/methods.length),
                     deadline,limit:best?.length??31});
    attempts++;visited+=r.nodes;
    if(r.moves){
      const word=(reversed?undoWord(r.moves):r.moves).map(m=>map[(m/3)|0]*3+m%3);
      if(applyFace(face,word)!==SOLVED) throw Error('bad reverse frame replay');
      if(!best||word.length<best.length)best=word;
    }
  }
  return {moves:best,visited,attempts};
}
