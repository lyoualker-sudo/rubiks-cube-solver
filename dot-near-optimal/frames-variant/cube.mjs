export const FACES = 'URFDLB';
export const SOLVED = [...FACES].map(x => x.repeat(9)).join('');
export const MOVES = [...FACES].flatMap(x => [x,x+'2',x+"'"]);
// Kociemba facelet order. Index tables define cubie position and orientation.
const corner = [[8,9,20],[6,18,38],[0,36,47],[2,45,11],[29,26,15],[27,44,24],[33,53,42],[35,17,51]];
const edge = [[5,10],[7,19],[3,37],[1,46],[32,16],[28,25],[30,43],[34,52],[23,12],[21,41],[50,39],[48,14]];
const C = corner.map(p => p.map(i => SOLVED[i]).join(''));
const E = edge.map(p => p.map(i => SOLVED[i]).join(''));
const normal = [[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
const cross = ([x,y,z],[a,b,c]) => [y*c-z*b,z*a-x*c,x*b-y*a];
function turn(v,n) { const c=cross(v,n), d=dot(v,n);return c.map((x,i)=>x+n[i]*d); }

const stickers=normal.flatMap((n,f)=>Array.from({length:9},(_,k)=>{
  const r=Math.floor(k/3)-1,c=k%3-1;
  const p=[[c,1,r],[1,-r,-c],[c,-r,1],[c,-1,-r],[-1,-r,c],[-c,-r,-1]][f];
  return [p,n];
}));
const key = (p,n) => p.join(',')+'/'+n.join(',');
const index = new Map(stickers.map(([p,n],i)=>[key(p,n),i]));
const apply = (s,map)=>map.map(i=>s[i]).join('');
export const faceMoves=normal.flatMap(n=>{
  const clockwise=Array(54);
  stickers.forEach(([p,v],i)=>{
    const dest=dot(p,n)===1? index.get(key(turn(p,n),turn(v,n))):i;
    clockwise[dest]=i;
  });
  const twice=clockwise.map(i=>clockwise[i]);
  return [clockwise,twice,twice.map(i=>clockwise[i])];
});
export function applyFace(s,moves) {
  for(const m of moves) {
    if(!faceMoves[m]) throw new Error('invalid turn');
    s=apply(s,faceMoves[m]);
  }
  return s;
}
function parity(a) {
  let n=0;for(let i=0;i<a.length;i++)for(let j=0;j<i;j++)n^=+(a[j]>a[i]);return n;
}
export function decode(s) {
  if(!/^[URFDLB]{54}$/.test(s)||[...FACES].some((f,i)=>s[i*9+4]!==f||s.split(f).length!==10))
    throw new Error('invalid facelets or nonstandard centers');
  const cp=[],co=[],ep=[],eo=[];
  for(const p of corner) {
    const colors=p.map(i=>s[i]), o=colors.findIndex(x=>x==='U'||x==='D');
    if(o<0) throw new Error('invalid corner');
    cp.push(C.indexOf(colors[o]+colors[(o+1)%3]+colors[(o+2)%3]));co.push(o);
  }
  for(const [i,j] of edge) {
    const id=E.indexOf(s[i]+s[j]);
    ep.push(id<0?E.indexOf(s[j]+s[i]):id);eo.push(+(id<0));
  }
  const sum=a=>a.reduce((x,y)=>x+y,0);
  if(cp.includes(-1)||ep.includes(-1)||new Set(cp).size!==8||new Set(ep).size!==12||
     sum(co)%3||sum(eo)%2||parity(cp)!==parity(ep)) throw new Error('unreachable cube');
  return {cp,co,ep,eo};
}
export const turns=faceMoves.map(m=>decode(apply(SOLVED,m)));
export function step(c,m) {
  const p=turns[m];
  return {
    cp:p.cp.map(i=>c.cp[i]), co:p.cp.map((i,j)=>(c.co[i]+p.co[j])%3),
    ep:p.ep.map(i=>c.ep[i]), eo:p.ep.map((i,j)=>(c.eo[i]+p.eo[j])%2),
  };
}

// Rotate both sticker coordinates and color labels; centers stay in URFDLB.
export function frame(s,axis,k=1) {
  const axisVector=normal[axis];
  const rot=x=>{for(let i=0;i<k;i++)x=turn(x,axisVector);return x;};
  const faceMap=normal.map(v=>{
    const w=rot(v);return normal.findIndex(n=>n.every((x,i)=>x===w[i]));
  });
  const out=Array(54);
  stickers.forEach(([p,v],i)=>{
    const j=index.get(key(rot(p),rot(v)));
    out[j]=FACES[faceMap[FACES.indexOf(s[i])]];
  });
  return [out.join(''),faceMap.map((_,i)=>faceMap.indexOf(i))];
}
const undoTurn=m=>m%3===1?m:m%3===0?m+2:m-2;
export const undoWord=word=>word.slice().reverse().map(undoTurn);
export function inverse({cp,co,ep,eo}) {
  const inv=(p,o,base)=>{
    const q=Array(p.length),r=Array(p.length);
    p.forEach((id,i)=>{q[id]=i;r[id]=(base-o[i])%base;});
    return [q,r];
  };
  const [a,b]=inv(cp,co,3),[c,d]=inv(ep,eo,2);
  return {cp:a,co:b,ep:c,eo:d};
}
