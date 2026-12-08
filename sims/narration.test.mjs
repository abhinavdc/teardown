import test from 'node:test';
import assert from 'node:assert/strict';
import {alignmentWords,compileNarration,narrationFrame} from './narration.mjs';
const words=[{text:'Oil',start:0.3,end:0.8},{text:'ഒരു',start:0.9,end:1.2},{text:'Valve',start:1.4,end:2},{text:'Lock',start:3,end:3.3},{text:'Links',start:3.4,end:4}];
const input={duration:5,words,cues:[{phrase:'Valve',target:'valve',actions:['highlight'],hold:0.5},{phrase:'Lock Links',target:'links',actions:['camera.focus']}],sourceDuration:10,anchors:[{phrase:'Lock Links',source:8}]};
test('mixed-language cues, source retiming, deterministic seeks',()=>{
 const tl=compileNarration(input);
 assert.equal(narrationFrame(tl,1.6).active[0].target,'valve');
 assert.equal(narrationFrame(tl,3).sourceTime,8);
 assert.equal(narrationFrame(tl,4.5).active.length,0);
 assert.deepEqual(narrationFrame(tl,1.6),narrationFrame(tl,1.6));
 assert.match(narrationFrame(tl,1.6).caption,/ഒരു/u);
});
test('reject missing and ambiguous phrases',()=>{
 assert.throws(()=>compileNarration({...input,cues:[{phrase:'missing',target:'x',actions:['highlight']}]}),/not found/);
 assert.throws(()=>compileNarration({...input,words:[...words,{text:'Valve',start:4.1,end:4.5}]}),/ambiguous/);
});
test('character timings preserve Malayalam combining characters',()=>{
 const chars=Array.from('ഒരു Oil');
 const w=alignmentWords({characters:chars,character_start_times_seconds:chars.map((_,i)=>i/10),character_end_times_seconds:chars.map((_,i)=>(i+1)/10)});
 assert.equal(w[0].text,'ഒരു'); assert.equal(w[1].text,'Oil');
});
test('overlapping exclusive actions fail',()=>{
 assert.throws(()=>compileNarration({...input,cues:[{phrase:'Valve',target:'a',actions:['camera.focus'],hold:2},{phrase:'Lock Links',target:'b',actions:['camera.focus']}]}),/overlapping/);
});
test('default time scale and disabled subtitles',()=>{
 const tl=compileNarration({duration:5,words,subtitle:false});
 assert.equal(narrationFrame(tl,2.5,20).sourceTime,10);
 assert.equal(narrationFrame(tl,2.5).caption,'');
});
