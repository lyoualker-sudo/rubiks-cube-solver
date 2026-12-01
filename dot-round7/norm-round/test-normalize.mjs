import assert from 'node:assert/strict';
import {applyFace,SOLVED} from './cube.mjs';
import {normalize} from './portfolio.mjs';
let seed=77519, checks=0;
function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return (seed>>>16)%18;}
for(let i=0;i<12000;i++){
 const a=Array.from({length:i%23},rnd), b=normalize(a);
 assert.equal(applyFace(SOLVED,a),applyFace(SOLVED,b));
 assert(b.length<=a.length);
 assert(b.every((x,j)=>j===0||((b[j-1]/3)|0)!==((x/3)|0)));
 checks++;
}
assert.deepEqual(normalize([1,0]),[2]);
assert.deepEqual(normalize([3,5]),[]);
assert.deepEqual(normalize([0,3,5,2]),[]);
console.log({checks});
