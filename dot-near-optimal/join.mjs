// Meet in the G1 quotient, not in the full cube. For a short tail t, a
// representative g with G1*g = G1*t*x supplies p1=g^-1. The remaining
// h=t*x*g^-1 is in G1. Solve h exactly within a bounded phase-2 search.
import {applyFace,decode,frame,inverse,SOLVED,turns,undoWord} from './norm-round/cube.mjs';
import {init} from './norm-round/solver.mjs';
import {normalize,portfolio} from './norm-round/portfolio.mjs';
const directions=[[0,0],[1,1],[2,1]];
const canonical=Array.from({length:7},(_,prev)=>Array.from(turns.keys()).filter(m=>{
 const f=m/3|0;return f!==prev&&!(prev<6&&f+3===prev);
}));
const legalG=[0,1,2,4,7,9,10,11,13,16];
const quarterOutside=m=>m%3!==1&&(m/3|0)%3!==0;
const phaseMoves=canonical.map(x=>x.filter(m=>legalG.includes(m)).map(m=>[legalG.indexOf(m),m]));
const r3=[729,243,81,27,9,3,1,0],r2=[1024,512,256,128,64,32,16,8,4,2,1,0];
const masks=new Int16Array(4096).fill(-1);
let serial=0;for(let i=0;i<4096;i++){let c=0;for(let x=i;x;x&=x-1)c++;if(c===4)masks[i]=serial++;}
const ident=decode(SOLVED);
const indexKey=(x,y,z)=>(x*2048+y)*495+z+1;
const inv=m=>m%3===0?m+2:m%3===2?m-2:m;
const wordCodeInv=(code)=>{const a=[];while(code>1){const m=code%18;a.push(inv(m));code=(code-m)/18;}return a;};
export function axisNormalize(sequence){
 const st=[];
 for(const m of sequence){
   const f=m/3|0, a=f%3, h=st.at(-1);
   const q=h?.[0]===a?h:[a,0,0];
   if(q!==h)st.push(q);
   const i=(f/3|0)+1;
   q[i]=(q[i]+m%3+1)%4;
   if(!q[1]&&!q[2])st.pop();
 }
 return st.flatMap(([a,x,y])=>[...(x?[3*a+x-1]:[]),...(y?[3*(a+3)+y-1]:[])]);
}
export function initJoin({depth=6,variants=3}={}){
 if(depth<1||depth>7||variants<1||variants>4)throw Error('invalid table spec');
 const {co,eo,sl,cp,ep,sp,dcp,dep}=init();
 const {dce,dcs,des}=init();
 const slTable=sl;
 const size=2**([0,8,11,14,17,20,23,24][depth]),mask=size-1;
 const keys=new Uint32Array(size), first=new Uint32Array(size);
 // For depth-7, use a compact second representative overflow only if configured.
 const second=variants>1?new Uint32Array(size):null;
 const third=variants>2?new Uint32Array(size):null;
 const fourth=variants>3?new Uint32Array(size):null;
 let filled=0,stored=0,visited=0;
 const hash=key=>{
   let h=(Math.imul(key^(key>>>13),0x9e3779b1)>>>0)&mask;
   for(;;h=(h+1)&mask) if(keys[h]===0||keys[h]===key)return h;
 };
 function insert(key,code){
   const h=hash(key);
   if(!keys[h]){keys[h]=key;first[h]=code;filled++;stored++;return;}
   if(second&&!second[h]){second[h]=code;stored++;return;}
   if(third&&!third[h]){third[h]=code;stored++;return;}
   if(fourth&&!fourth[h]){fourth[h]=code;stored++;}
 }
 function build(x,y,z,k,prev,code){
   if(!k){visited++;insert(indexKey(x,y,z),code);return;}
   const ma=x*18,mb=y*18,mc=z*18;
   const next=canonical[prev];
   for(let i=0;i<next.length;i++){
    const m=next[i];
    if(prev===6&&!quarterOutside(m))continue;
    build(co[ma+m],eo[mb+m],sl[mc+m],k-1,m/3|0,code*18+m);
   }
 }
 for(let d=0;d<=depth;d++)build(0,0,masks[3840],d,6,1);
 if(filled>size*.9)throw Error('join table dangerously dense');
 const permutation=new Uint8Array(12), tcp=turns.map(x=>x.cp),tep=turns.map(x=>x.ep);
 // Only compute G's permutations for actual quotient matches.
 function rankPart(a,from,n){
   let id=0;
   for(let i=0;i<n;i++){
    let below=0;const a0=a[from+i];
    for(let j=i+1;j<n;j++)below+=+(a[from+j]<a0);
    id=id*(n-i)+below;
   }
   return id;
 }
 const mv=new Uint8Array(depth+5);
 const cbuf=new Uint8Array((depth+6)*8), ebuf=new Uint8Array((depth+6)*12);
 cbuf.set(ident.cp);ebuf.set(ident.ep);
 function residual(code, zc,ze, cb,eb){
   let len=0;
   while(code>1){const m=code%18;mv[len++]=m;code=(code-m)/18;}
   for(let j=0;j<len;j++){
    const t=mv[len-1-j], c=tcp[t],e=tep[t],ac=j*8,ae=j*12;
    for(let i=0;i<8;i++)cbuf[ac+8+i]=cbuf[ac+c[i]];
    for(let i=0;i<12;i++)ebuf[ae+12+i]=ebuf[ae+e[i]];
   }
   for(let i=0;i<8;i++)permutation[i]=cbuf[len*8+zc[cb+i]];
   const cp=rankPart(permutation,0,8);
   for(let i=0;i<12;i++)permutation[i]=ebuf[len*12+ze[eb+i]];
   const ep=rankPart(permutation,0,8),sp=rankPart(permutation,8,4);
   return [cp,ep,sp,len];
 }
 
 function run(face,best,{tailDepth=4,maxNodes=25_000_000,maxTries=10_000,perBucket=2500,slack=0,tail6Gate=0,filter=true,spin=0,comb=false,extra=0,extraTail=4,onlyExtra=false,lead=0,leadMin=0,leadTail=5,leadMode=0,maxLength=21}={}){
   let nodes=0,attempts=0,gains=0,hits=0,matched=0,kept=0, cut=false, expansions6=0,tested=0,extraHits=0,leadHits=0;
   const min=best?.length??maxLength,p2path=new Uint8Array(25);
   const trails=new Array(40).fill(0).map(()=>[]), rank=Math.max;
   function scan(z,view){
     const C=new Uint8Array((tailDepth+1)*8),O=new Uint8Array(C.length),
           E=new Uint8Array((tailDepth+1)*12),F=new Uint8Array(E.length);
     C.set(z.cp);O.set(z.co);E.set(z.ep);F.set(z.eo);
     const leads=views[view].lead;
     const variant=(arr,lim)=>{
       const head=[];for(let j=0;j<arr.length&&j<lim;j++){
         const m=arr[j];head.unshift(inv(m));
         const suffix=head.reduce((a,v)=>a*18+v,0);
         prefixes.push([arr.slice(0,j+1),suffix,18**head.length]);
       }
     };
     const prefixes=[];
     if(lead&&best&&best.length>=leadMin&&leads?.length){
       variant(leads,lead);
       if(leadMode===1){const a=leads[0];for(const m of [3*(a/3|0),3*(a/3|0)+1,3*(a/3|0)+2])if(m!==a)variant([m],1);}
       if(leadMode===2){
         const a=leads[0],b=leads[1];
         if(b!==undefined&&(a/3|0)%3===(b/3|0)%3&&(a/3|0)!==(b/3|0))variant([b,a],2);
         for(const j of [1,2])if(leads[j]!==undefined&&(leads[j]/3|0)!==(a/3|0))variant([leads[j]],1);
       }
     }
     function look(k,last,mv,tailCode){
       const cb=k*8,eb=k*12;
       const query=!k||quarterOutside(mv);
       const gate=k===5&&tailDepth>5&&tail6Gate!==0;
       let plausible=true;
       if(query||gate){
         let r=0,s=0,m=0;
         for(let j=0;j<8;j++){const u=O[cb+j];if(u)r+=(3-u)*r3[C[cb+j]];}
         for(let j=0;j<12;j++){s+=F[eb+j]*r2[E[eb+j]];if(j>=8)m|=1<<E[eb+j];}
         const sl=masks[m], d=dce[r*2048+s], a=dcs[r*495+sl], b=des[s*495+sl];
         const candidate=(!filter||(d<=depth&&a<=depth&&b<=depth));
         let h=-1,key=0;
         if(candidate&&(query||tail6Gate===-1)){
           tested++;
           key=indexKey(r,s,sl); h=hash(key);
         }
         if(gate){
           plausible=tail6Gate===-1?h>=0&&keys[h]===key:Math.max(a,b,d)<=tail6Gate;
           if(plausible)expansions6++;
         }
         const consume=(slot,suffix,radix)=>{
           for(let j=0;j<variants;j++){
             const base=j===0?first[slot]:j===1?second[slot]:j===2?third[slot]:fourth[slot];
             if(!base)break;
             if(radix!==1){
               // The appended moves should add length, not duplicate known
               // shorter representatives or the symmetric commuting order.
               const end=base%18;
               const head=Math.floor(suffix/(radix/18));
               if(base===1||!canonical[end/3|0].includes(head))continue;
             }
             const code=base*radix+suffix;
             const [c,e,s,len]=residual(code,C,E,cb,eb);
             const p2Bound=rank(dcp[c*24+s],dep[e*24+s]);
             const lower=k+len+p2Bound;
             if(lower<min+slack){
               matched++;
               if(trails[lower].length<perBucket){trails[lower].push([c,e,s,k,len,tailCode,code,view,p2Bound]);kept++;}
             }
           }
         };
         if(query&&!onlyExtra&&h>=0&&keys[h]===key){hits++;consume(h,0,1);}
         if(query&&k<=leadTail&&Math.max(a,b,d)<=depth+lead&&prefixes.length){
           for(const [seq,suffix,radix] of prefixes){
             let x=r,y=s,z=sl;
             for(let j=0;j<seq.length;j++){const m=seq[j];x=co[x*18+m];y=eo[y*18+m];z=slTable[z*18+m];}
             if(dce[x*2048+y]>depth||dcs[x*495+z]>depth||des[y*495+z]>depth)continue;
             const key2=indexKey(x,y,z), slot=hash(key2);
             if(keys[slot]===key2){leadHits++;consume(slot,suffix,radix);}
           }
         }
         if(query&&extra>0&&k<=extraTail&&Math.max(a,b,d)<=depth+extra){
           const x=r*18,y=s*18,z=sl*18;
           for(let at=0;at<18;at++){
             const a0=co[x+at],b0=eo[y+at],c0=slTable[z+at];
             const L=Math.max(dce[a0*2048+b0],dcs[a0*495+c0],des[b0*495+c0]);
             if(L<=depth){
               const q=indexKey(a0,b0,c0),j=hash(q);
               if(keys[j]===q){extraHits++;consume(j,inv(at),18);}
             }
             if(extra<2||L>depth+1)continue;
             const u=a0*18,v=b0*18,w=c0*18;
             // g = g7 * b^-1 * a^-1; reverse adjacency if canonical.
             for(const m of canonical[inv(at)/3|0]){
               const bt=inv(m);
               const c2=co[u+bt],e2=eo[v+bt],l2=slTable[w+bt];
               if(dce[c2*2048+e2]>depth||dcs[c2*495+l2]>depth||des[e2*495+l2]>depth)continue;
               const q=indexKey(c2,e2,l2),j=hash(q);
               if(keys[j]===q){extraHits++;consume(j,m*18+inv(at),18*18);}
             }
           }
         }
       }
       if(k===tailDepth||!plausible)return;
       const nb=cb+8,ne=eb+12;
       for(const m of canonical[last]){
         const a=turns[m];
         for(let i=0;i<8;i++){C[nb+i]=C[cb+a.cp[i]];const d=O[cb+a.cp[i]]+a.co[i];O[nb+i]=d>=3?d-3:d;}
         for(let i=0;i<12;i++){E[ne+i]=E[eb+a.ep[i]];F[ne+i]=F[eb+a.ep[i]]^a.eo[i];}
         look(k+1,m/3|0,m,tailCode*18+m);
       }
     }
     look(0,6,-1,1);
   }
   const views=[false,true].flatMap(reversed=>directions.flatMap(ax=>{
     const [raw,map]=frame(face,...ax);
     return [0,...(spin==='all'?[1,2,3]:spin?[spin]:[])].map(shift=>{
       let [f,p]=shift?frame(raw,0,shift):[raw,[0,1,2,3,4,5]];
       const x=decode(f);
       const remap=p.map(i=>map[i]);
       const leads=lead&&best?(reversed?undoWord(best):best).slice(0,Math.max(lead,3)).map(m=>3*remap.indexOf(m/3|0)+m%3):[];
       return {z:reversed?x:inverse(x),map:remap,reversed,lead:leads};
     });
   }));
   for(let i=0;i<views.length;i++)scan(views[i].z,i);
   function search2(c,e,s,r,last,k){
     if(++nodes>maxNodes){cut=true;return false;}
     if(rank(dcp[c*24+s],dep[e*24+s])>r)return false;
     if(!r)return c===0&&e===0&&s===0;
     const a=c*10,b=e*10,d=s*10,L=phaseMoves[last];
     for(let i=0;i<L.length;i++){
       const [m,t]=L[i]; p2path[k]=t;
       if(search2(cp[a+m],ep[b+m],sp[d+m],r-1,t/3|0,k+1))return true;
       if(cut)return false;
     }
     return false;
   }
   const tried=new Set(),steps=[];
   for(let i=0;i<trails.length&&!cut&&i<(best?.length??maxLength)+slack;i++){
     for(const a of trails[i]){
       if(attempts>=maxTries||cut||i>=(best?.length??maxLength)+slack)break;
       const [c,e,s,l1,l2,t,g,v,start]=a;
       const {map,reversed}=views[v];
       attempts++;
       const max=(best?.length??maxLength)-1-l1-l2+slack;
       // At equal full-state keys, shorter wraps dominate when no cancellation
       // window is used. Still retain all separate arms when slack permits joins.
       if(!slack){
         const key=((c*40320+e)*24+s)*32+v;
         if(tried.has(key))continue;
         tried.add(key);
       }
       for(let d=start;d<=max&&d<=20;d++){
         if(search2(c,e,s,d,6,0)){
           const p=wordCodeInv(g),q=undoWord(Array.from(p2path.subarray(0,d))),tail=wordCodeInv(t);
           const rest=(comb?axisNormalize:normalize)([...p,...q,...tail]);
           if(!best||rest.length<best.length){
             const w=(reversed?undoWord(rest):rest).map(m=>map[m/3|0]*3+m%3);
             if(applyFace(face,w)!==SOLVED)throw Error('G1 join failed replay');
             steps.push([best?.length??null,w.length,l2,d,l1,v]);best=w;gains++;
           }break;
         }
         if(cut)break;
       }
     }
     if(attempts>=maxTries)break;
   }
   return {moves:best,nodes,attempts,hits,matched,kept,cut,gains,steps,expansions6,tested,extraHits,leadHits};
 }
 return {run,info:{depth,variants,filled,stored,visited,bytes:keys.byteLength+first.byteLength+(second?.byteLength??0)+(third?.byteLength??0)+(fourth?.byteLength??0)}};
}
