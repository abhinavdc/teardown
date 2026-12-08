#!/usr/bin/env node
// Node 20+, FFprobe on PATH. Audio, alignment and timeline are kept together.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {FFPROBE} from '../paths.mjs';
import {alignmentWords,compileNarration} from './narration.mjs';
const [specFile,outDir='teardown-out/narration']=process.argv.slice(2);
if(!specFile) throw new Error('Usage: node sims/prepare-narration.mjs spec.json [output-directory]');
const spec=JSON.parse(fs.readFileSync(specFile,'utf8'));
const base=path.dirname(path.resolve(specFile));
const absolute=p=>path.resolve(base,p);
const transcript=spec.text;
if(typeof transcript!=='string'||!transcript.trim())throw new Error('Narration text required');
fs.mkdirSync(outDir,{recursive:true});
const api=async (url,options)=>{
  const key=process.env.ELEVENLABS_API_KEY;
  if(!key)throw new Error('Set ELEVENLABS_API_KEY or provide existing alignment');
  const res=await fetch('https://api.elevenlabs.io/v1/'+url,{...options,headers:{'xi-api-key':key,...options.headers}});
  if(!res.ok)throw new Error('ElevenLabs HTTP '+res.status);
  return res.json();
};
let audio,alignment;
if(spec.audio){
  audio=absolute(spec.audio);
  if(spec.alignment)alignment=JSON.parse(fs.readFileSync(absolute(spec.alignment),'utf8'));
  else {
    const form=new FormData();
    form.append('file',new Blob([fs.readFileSync(audio)]),path.basename(audio));
    form.append('text',transcript);
    alignment=await api('forced-alignment',{method:'POST',body:form});
  }
} else {
  if(!spec.voiceId)throw new Error('voiceId or audio required');
  const response=await api('text-to-speech/'+encodeURIComponent(spec.voiceId)+'/with-timestamps?output_format=mp3_44100_128',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...spec.tts,text:transcript})
  });
  audio=path.join(outDir,'narration.mp3');
  if(!response.audio_base64||!response.alignment)throw new Error('TTS did not return audio and alignment; use existing audio and reviewed word timings');
  fs.writeFileSync(audio,Buffer.from(response.audio_base64,'base64'));
  alignment=response.alignment;
}
const duration=Number(execFileSync(FFPROBE,['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',audio],{encoding:'utf8'}).trim());
const words=alignmentWords(alignment);
const timeline=compileNarration({...spec,words,duration});
fs.writeFileSync(path.join(outDir,'alignment.json'),JSON.stringify(alignment,null,2)+'\n');
fs.writeFileSync(path.join(outDir,'timeline.json'),JSON.stringify({...timeline,audio:path.relative(path.resolve(outDir),path.resolve(audio))},null,2)+'\n');
console.log('Narration timeline: '+path.join(outDir,'timeline.json')+' ('+duration.toFixed(2)+'s)');
