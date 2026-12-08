// Speech timeline: pure, deterministic and independent of the renderer.
const fail = message => { throw new Error('Narration: '+message); };
const finite = Number.isFinite;
const tokens = s => String(s).normalize('NFC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
export function alignmentWords(data) {
  const a = data.alignment ?? data;
  if (Array.isArray(a.words)) return a.words.filter(w => String(w.text ?? w.word ?? '').trim()).map(w => ({text:w.text ?? w.word,start:w.start,end:w.end}));
  const chars = a.characters, starts = a.character_start_times_seconds, ends = a.character_end_times_seconds;
  if (!Array.isArray(chars) || chars.length !== starts?.length || chars.length !== ends?.length) fail('missing character or word alignment');
  const words=[]; let word=null;
  for (let i=0;i<chars.length;i++) {
    if (/^\s+$/u.test(chars[i])) { if(word) words.push(word); word=null; continue; }
    if (!word) word={text:'',start:starts[i],end:ends[i]};
    word.text+=chars[i]; word.end=ends[i];
  }
  if(word) words.push(word);
  return words;
}
export function compileNarration({duration, words, cues=[], captions, sourceDuration, anchors=[], subtitle=true}) {
  if (!finite(duration)||duration<=0) fail('positive audio duration required');
  if (!Array.isArray(words)||!words.length) fail('no aligned words');
  let last=0;
  for(const w of words) {
    if(typeof w.text!=='string'||!finite(w.start)||!finite(w.end)||w.start<last-0.001||w.end<w.start||w.end>duration+0.05) fail('invalid or unordered word: '+w.text);
    last=w.start;
  }
  const flat=words.flatMap((w,i)=>tokens(w.text).map(token=>({token,i})));
  const match=(phrase, occurrence)=>{
    const query=tokens(phrase);
    if(!query.length) fail('empty phrase');
    const matches=[];
    for(let i=0;i<=flat.length-query.length;i++) if(query.every((s,j)=>s===flat[i+j].token)) matches.push([words[flat[i].i].start,words[flat[i+query.length-1].i].end]);
    if(!matches.length) fail('phrase not found: '+phrase);
    if(occurrence===undefined && matches.length!==1) fail('ambiguous phrase; specify occurrence (1-based): '+phrase);
    const m=matches[(occurrence??1)-1];
    if(!m) fail('invalid occurrence for '+phrase);
    return m;
  };
  const ids=new Set();
  const resolved=cues.map((c,i)=>{
    const id=c.id??'cue-'+i;
    if(ids.has(id)) fail('duplicate cue ID: '+id); ids.add(id);
    if(typeof c.target!=='string'||!c.target||!Array.isArray(c.actions)||!c.actions.length||c.actions.some(a=>typeof a!=='string'||!a)) fail('cue requires target and actions: '+id);
    const [start,end]=match(c.phrase,c.occurrence);
    const lead=c.lead??0, hold=c.hold??0;
    if(!finite(lead)||lead<0||!finite(hold)||hold<0) fail('invalid lead/hold: '+id);
    return {...c,id,start:Math.max(0,start-lead),end:Math.min(duration,end+hold),spokenStart:start,spokenEnd:end};
  }).sort((a,b)=>a.start-b.start);
  // Exclusive actions cannot fight for the same camera or motion track.
  for(let i=0;i<resolved.length;i++) for(let j=i+1;j<resolved.length&&resolved[j].start<resolved[i].end;j++) {
    const a=resolved[i],b=resolved[j];
    for(const prefix of ['camera.','animate.']) if(a.actions.some(x=>x.startsWith(prefix))&&b.actions.some(x=>x.startsWith(prefix))) fail('overlapping '+prefix+' cues: '+a.id+', '+b.id);
  }
  const subs=[];
  if(captions) {
    for(const c of captions) { const [start,end]=match(c.phrase,c.occurrence); subs.push({text:c.text??c.phrase,start,end}); }
  } else {
    let group=[];
    const flush=()=>{if(group.length)subs.push({text:group.map(w=>w.text).join(' '),start:group[0].start,end:group.at(-1).end});group=[];};
    for(const w of words) {
      if(group.length&&(group.length>=6||w.end-group[0].start>3.5||w.start-group.at(-1).end>0.45))flush();
      group.push(w);
      if(/[.!?।]$/u.test(w.text))flush();
    }
    flush();
  }
  subs.sort((a,b)=>a.start-b.start);
  for(let i=1;i<subs.length;i++) if(subs[i].start<subs[i-1].end-0.001) fail('overlapping captions');
  if(anchors.length&&(!finite(sourceDuration)||sourceDuration<=0))fail('anchors require sourceDuration');
  if(sourceDuration!==undefined&&(!finite(sourceDuration)||sourceDuration<=0))fail('invalid sourceDuration');
  const points=[{at:0,source:0},...anchors.map(a=>({at:match(a.phrase,a.occurrence)[0],source:a.source})),{at:duration,source:sourceDuration??duration}];
  for(let i=1;i<points.length;i++) if(!finite(points[i].source)||points[i].source<points[i-1].source||points[i].at<=points[i-1].at)fail('anchors must be ordered and strictly increasing in speech time, nondecreasing in source time');
  return {version:1,duration,sourceDuration:sourceDuration??null,points,cues:resolved,captions:subtitle?subs:[],words};
}
export function narrationFrame(timeline,t,sourceDuration=timeline.sourceDuration??timeline.duration) {
  const time=Math.min(timeline.duration,Math.max(0,t));
  const points=timeline.points;
  let source;
  if(timeline.sourceDuration===null) source=time/timeline.duration*sourceDuration;
  else {
    let i=1; while(i<points.length-1&&time>points[i].at)i++;
    const a=points[i-1],b=points[i];source=a.source+(b.source-a.source)*(time-a.at)/(b.at-a.at);
  }
  const active=timeline.cues.filter(c=>time>=c.start&&time<c.end).map(c=>({...c,progress:(time-c.start)/(c.end-c.start)}));
  return {time,sourceTime:source,active,caption:timeline.captions.find(c=>time>=c.start&&time<c.end)?.text??''};
}
