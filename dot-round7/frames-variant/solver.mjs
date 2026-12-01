import {turns, step} from './cube.mjs';

const A = [...turns.keys()], B = [0,1,2,4,7,9,10,11,13,16];
const fact = [1,1,2,6,24,120,720,5040,40320];
const maskIds = new Int16Array(4096).fill(-1);
const masks = [];
for(let m=0;m<4096;m++) {
  let bits=0;for(let v=m;v;v&=v-1)bits++;
  if(bits===4){maskIds[m]=masks.length;masks.push(m);}
}
const sliceGoal=maskIds[0xf00];
const ori=(a,base)=>a.slice(0,-1).reduce((x,y)=>x*base+y,0);
function unori(id,n,base) {
  const a=Array(n);let sum=0;
  for(let i=n-2;i>=0;i--){a[i]=id%base;sum+=a[i];id=Math.floor(id/base);}
  a[n-1]=(base-sum%base)%base;return a;
}
function perm(a) {
  let id=0;for(let i=0;i<a.length;i++){
    let less=0;for(let j=i+1;j<a.length;j++) less+=+(a[j]<a[i]);
    id=id*(a.length-i)+less;
  }return id;
}
function unperm(id,n) {
  const options=Array.from({length:n},(_,i)=>i),a=[];
  for(let j=n-1;j>=0;j--){a.push(options.splice(Math.floor(id/fact[j]),1)[0]);id%=fact[j];}
  return a;
}
function table(size,moves,prepare,change) {
  const t=new Uint16Array(size*moves.length);
  for(let i=0;i<size;i++) {
    const state=prepare(i);
    for(let j=0;j<moves.length;j++) t[i*moves.length+j]=change(state,turns[moves[j]]);
  }
  return t;
}
function moveOri(x,p,o,base) {
  let code=0;
  for(let i=0;i<x.length-1;i++)code=code*base+(x[p[i]]+o[i])%base;
  return code;
}
function product(a,b,na,nb,nm,ga=0,gb=0) {
  const d=new Uint8Array(na*nb).fill(255),q=new Uint32Array(na*nb);
  const g=ga*nb+gb; d[g]=0;q[0]=g;
  let tail=1;
  for(let head=0;head<tail;head++){
    const k=q[head],i=Math.floor(k/nb),j=k%nb;
    for(let m=0;m<nm;m++){
      const p=a[i*nm+m]*nb+b[j*nm+m];
      if(d[p]===255){d[p]=d[k]+1;q[tail++]=p;}
    }
  }
  if(tail!==d.length)throw Error('disconnected projection');
  return d;
}
let cached;
export function init() {
  if(cached)return cached;
  const co=table(2187,A,i=>unori(i,8,3),(v,m)=>moveOri(v,m.cp,m.co,3));
  const eo=table(2048,A,i=>unori(i,12,2),(v,m)=>moveOri(v,m.ep,m.eo,2));
  const sl=table(495,A,i=>masks[i],(v,m)=>{
    let mask=0;for(let i=0;i<12;i++)mask|=((v>>m.ep[i])&1)<<i;return maskIds[mask];
  });
  const cp=table(40320,B,i=>unperm(i,8),(v,m)=>perm(m.cp.map(j=>v[j])));
  const ep=table(40320,B,i=>unperm(i,8),(v,m)=>perm(m.ep.slice(0,8).map(j=>v[j])));
  const sp=table(24,B,i=>unperm(i,4),(v,m)=>perm(m.ep.slice(8).map(j=>v[j-8])));
  return cached={
    co,eo,sl,cp,ep,sp,
    dcs:product(co,sl,2187,495,18,0,sliceGoal),
    des:product(eo,sl,2048,495,18,0,sliceGoal),
    dcp:product(cp,sp,40320,24,10),
    dep:product(ep,sp,40320,24,10)
  };
}
const allowed = Array.from({length:7},(_,prev)=>A.filter(m=>{
  const f=(m/3)|0;
  return f!==prev && !(prev<6 && f+3===prev); // commuting opposites: one canonical order
}));
const onlyB=allowed.map(a=>a.filter(m=>B.includes(m)).map(m=>[B.indexOf(m),(m/3)|0]));
const anyA=allowed.map(a=>a.map(m=>[m,(m/3)|0]));

export function solve(cube,{maxNodes=15_000_000,maxEndpoints=550,cornerOnly=false,limit=31, firstOnly=false, deadline=Infinity}={}) {
  const {co,eo,sl,cp,ep,sp,dcs,des,dcp,dep}=init();
  const p=[],q=[];
  let best=null,bestLen=limit,nodes=0,endpoints=0,stop=false;
  function phase2(c,e,s,depth,prev,k) {
    if(++nodes>maxNodes || ((nodes & 4095)===0 && performance.now()>=deadline)){stop=true;return false;}
    const lower=cornerOnly?dcp[c*24+s]:Math.max(dcp[c*24+s],dep[e*24+s]);
    if(lower>depth)return false;
    if(!depth)return c===0&&e===0&&s===0;
    for(const [m,f] of onlyB[prev]){
      q[k]=B[m];
      if(phase2(cp[c*10+m],ep[e*10+m],sp[s*10+m],depth-1,f,k+1))return true;
      if(stop)return false;
    }
    return false;
  }
  function endpoint(len,prev) {
    if(++endpoints>maxEndpoints){stop=true;return;}
    let state=cube;
    for(let i=0;i<len;i++)state=step(state,p[i]);
    const c=perm(state.cp),e=perm(state.ep.slice(0,8)),s=perm(state.ep.slice(8));
    const start=cornerOnly?dcp[c*24+s]:Math.max(dcp[c*24+s],dep[e*24+s]);
    for(let d=start;d<=18&&len+d<bestLen;d++){
      if(phase2(c,e,s,d,prev,0)) {
        best=p.slice(0,len).concat(q.slice(0,d));
        bestLen=best.length;if(firstOnly)stop=true;return;
      }
      if(stop)return;
    }
  }
  function phase1(c,e,s,depth,prev,i) {
    if(++nodes>maxNodes || ((nodes & 4095)===0 && performance.now()>=deadline)){stop=true;return;}
    if(Math.max(dcs[c*495+s],des[e*495+s])>depth)return;
    if(!depth){endpoint(i,prev);return;}
    for(const [m,f] of anyA[prev]){
      p[i]=m;
      phase1(co[c*18+m],eo[e*18+m],sl[s*18+m],depth-1,f,i+1);
      if(stop)return;
    }
  }
  let mask=0;cube.ep.forEach((x,i)=>{if(x>=8)mask|=1<<i;});
  const c=ori(cube.co,3),e=ori(cube.eo,2),s=maskIds[mask];
  const start=Math.max(dcs[c*495+s],des[e*495+s]);
  for(let d=start;d<=12&&d<bestLen&&!stop;d++)phase1(c,e,s,d,6,0);
  return {moves:best,nodes,endpoints,stop};
}
