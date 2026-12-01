// Dynamic G1 sandwich: enumerate a short outer tail, then solve its shifted
// state through G1. Rank search branches using general subgroup bounds only.
import {applyFace,decode,frame,inverse,SOLVED,step,turns,undoWord} from './norm-round/cube.mjs';
import {init,solve} from './norm-round/solver.mjs';
import {normalize,portfolio} from './norm-round/portfolio.mjs';
const axes=[[0,0],[1,1],[2,1]];
const canonical=Array.from({length:7},(_,prev)=>Array.from(turns.keys()).filter(m=>{
 const f=m/3|0;return f!==prev&&!(prev<6&&f+3===prev);
}));
const pow3=[729,243,81,27,9,3,1,0],pow2=[1024,512,256,128,64,32,16,8,4,2,1,0];
const slMasks=new Int16Array(4096).fill(-1);
let n=0;
for(let i=0;i<4096;i++){let b=0;for(let v=i;v;v&=v-1)b++;if(b===4)slMasks[i]=n++;}
const isG1=m=>m%3===1||(m/3|0)%3===0;
export function cosetInverseRaw({cp,co,ep,eo}){
 let c=0,e=0,mask=0;
 for(let k=0;k<8;k++) c+=((3-co[k])%3)*pow3[cp[k]];
 for(let k=0;k<12;k++){e+=eo[k]*pow2[ep[k]]; if(k>=8)mask|=1<<ep[k];}
 return [c,e,slMasks[mask]];
}
function inspect(x,{tailDepth,lengthCount,extraScore}){
 const {dcs,des,dce}=init();
 const keep=Array.from({length:tailDepth+1},()=>[]);
 const path=[];
 let order=0;
 const c=new Uint8Array((tailDepth+1)*8),o=new Uint8Array((tailDepth+1)*8),
       e=new Uint8Array((tailDepth+1)*12),f=new Uint8Array((tailDepth+1)*12);
 c.set(x.cp);o.set(x.co);e.set(x.ep);f.set(x.eo);
 const seeds=Array.from({length:tailDepth+1},(_,len)=>Array.from({length:6},()=>new Map()));
 function visit(len,last,lastMove){
   const cb=len*8,eb=len*12;
   if(len>=2&&!isG1(lastMove)){
      let co=0,eo=0,raw=0;
      for(let k=0;k<8;k++)co+=((3-o[cb+k])%3)*pow3[c[cb+k]];
      for(let k=0;k<12;k++){eo+=f[eb+k]*pow2[e[eb+k]];if(k>=8)raw|=1<<e[eb+k];}
      const si=slMasks[raw],a=dcs[co*495+si],b=des[eo*495+si],d=dce[co*2048+eo],h=Math.max(a,b,d);
      const key=(co*2048+eo)*495+si;
      // Keep more than one *leading tail face* at every depth, but prevent
      // duplicate quotient information within a face. No reference/par input.
      const score=h*64+a+b+d+(extraScore?(!d||!a||!b?-1:0):0);
      const group=seeds[len][last], previous=group.get(key);
      if(previous===undefined||score<previous.score)group.set(key,{score,h,order:order++,path:path.slice(0,len),len});
   }
   if(len===tailDepth)return;
   const nb=cb+8,ne=eb+12;
   for(const m of canonical[last]){
    const a=turns[m];
    for(let k=0;k<8;k++){c[nb+k]=c[cb+a.cp[k]];const v=o[cb+a.cp[k]]+a.co[k];o[nb+k]=v>=3?v-3:v;}
    for(let k=0;k<12;k++){e[ne+k]=e[eb+a.ep[k]];f[ne+k]=f[eb+a.ep[k]]^a.eo[k];}
    path[len]=m;
    visit(len+1,m/3|0,m);
   }
 }
 visit(0,6,-1);
 for(let len=2;len<=tailDepth;len++){
  const lists=seeds[len].map(g=>[...g.values()].sort((a,b)=>a.score-b.score||a.order-b.order).slice(0,lengthCount));
  const selected=[];
  // Avoid concentrating all visits on nearly identical tails.
  for(let k=0;k<lengthCount;k++){
   const at=lists.flatMap(g=>g[k]?[g[k]]:[]).sort((a,b)=>a.score-b.score||a.order-b.order);
   selected.push(...at);
  }
  keep[len]=selected.slice(0,lengthCount);
 }
 return keep;
}
export function candidates(face,opts){
 return [false,true].flatMap(reversed=>axes.flatMap(ax=>{
   const [raw,map]=frame(face,...ax),cube=decode(raw);
   const z=reversed?cube:inverse(cube);
   const keep=inspect(z,opts);
   return keep.flatMap(ls=>ls.map(o=>({...o,z,map,reversed})));
 }));
}
export function sandwich(face,best,{tailDepth=3,lengthCount=6,maxNodes=64_000_000,maxEndpoints=95_000,base=null,extraScore=false,byDepth=false}={}){
 if(!best)best=portfolio(face,'norm4',base??{}).moves;
 let nodes=0,gains=0,attempts=0;
 const work=candidates(face,{tailDepth,lengthCount,extraScore});
 work.sort((a,b)=>{
  const da=a.h+a.len,db=b.h+b.len;
  return (byDepth?a.len-b.len:0)||da-db||a.score-b.score;
 });
 const steps=[];
 for(let p=0;p<work.length;p++){
   const r=work[p], budget=Math.floor((maxNodes-nodes)/(work.length-p)),limit=(best?.length??31)+r.len;
   if(budget<100)break;
   let x=r.z;
   for(const move of r.path)x=step(x,move);
   const rr=solve(inverse(x),{maxNodes:budget-1,maxEndpoints:Math.ceil(maxEndpoints/work.length),limit});
   attempts++;nodes+=rr.nodes;
   if(!rr.moves)continue;
   const combo=normalize([...rr.moves,...undoWord(r.path)]);
   if(best&&combo.length>=best.length)continue;
   const word=(r.reversed?undoWord(combo):combo).map(m=>r.map[m/3|0]*3+m%3);
   if(applyFace(face,word)!==SOLVED)throw Error('bad sandwich replay');
   steps.push([best?.length??null,word.length,r.len,r.h,r.reversed]);best=word;gains++;
 }
 return {moves:best,nodes,gains,attempts,steps};
}
