# Narration-driven mechanical films

Use Node 20+, ffmpeg/ffprobe, and (for API calls) ELEVENLABS_API_KEY. Never commit voice API keys or paid/generated audio. This is an opt-in capture workflow; existing music and live demos still work as before.

1. Write a short, conversational script. For Malayalam, use English technical terms naturally, and have a native speaker review pronunciation and meaning.
2. Declare semantic cues in a spec. Each cue matches an exact spoken phrase (Unicode-normalized, case-insensitive, ignoring punctuation); use occurrence (1-based) when repeated. lead and hold in seconds extend the effect. Camera and animation tracks cannot overlap.
3. Prepare real alignment: `node sims/prepare-narration.mjs path/to/spec.json teardown-out/narration`. Set voiceId and optional tts (model_id, voice_settings, etc.) to generate via ElevenLabs with timestamps, or audio (relative to spec) and optional alignment file to reuse an MP3/WAV. Alignment accepts ElevenLabs character data or {words:[{text,start,end}]}. With audio and no alignment the script requests ElevenLabs forced alignment. Malayalam is not listed in the published forced-alignment language list; do not trust the result blindly. Prefer timestamped multilingual TTS when available or supply reviewed/manual word alignment. Never substitute guessed timings. No API call is made when both audio and alignment are provided.
4. Wire the simulation: `render(sourceTime, beat, narration)` in runSim or `window.seek(sourceTime, narration)` for a standalone HTML page. The narration object contains time, sourceTime, active cues (target, actions, progress, start/end), and caption. Map named targets to real geometry and actions to deterministic functions. Reset highlight/camera state every frame before applying active cues. Existing scenes do not magically implement these actions; build their adapter. Never invent mechanics or move independent links out of their physical constraints.
5. Optional sourceDuration and anchors map spoken phrase starts to source timeline seconds. With no sourceDuration/anchors, the whole original film scales proportionally to audio length. Explicit anchors preserve phase synchronization and allow slowing or holding a scene (repeated source times). Keep anchors in spoken order; add the source duration and endpoints automatically. Avoid using motion actions to independently override the physical pose if source-time mapping already drives it.
6. Render and review:
```sh
node sims/capture.mjs ./my-machine.html --narration teardown-out/narration/timeline.json --size 1080x1920 --dpr 1 --stills cues --out teardown-out/cues.png
node sims/capture.mjs ./my-machine.html --narration teardown-out/narration/timeline.json --size 1080x1920 --dpr 1 --out teardown-out/final.mp4
```
Add --music bed.mp3 and/or --sfx score.wav if desired; narration is normalized and beds use conservative static gains (not automatic dynamic ducking). SFX must be rendered on the narration timeline. Music beat warping is disabled for narrated captures. Subtitles are phrase-level (or explicit captions matching a spoken phrase), with subtitle:false to hide them. Install a Malayalam-capable font such as Noto Sans Malayalam on the rendering machine. Captions appear in captured frames, not the standalone live player. Review caption placement against existing HUD/labels.

## Example

```json
{
  "text": "Oil ഒരു ചെറിയ Valve-ലൂടെ ഒഴുകുമ്പോൾ, രണ്ട് Lock Links നേരെയാകുന്നു.",
  "audio": "./voice.mp3",
  "alignment": "./alignment.json",
  "sourceDuration": 12,
  "anchors": [{"phrase":"Valve","source":3},{"phrase":"Lock Links","source":8}],
  "cues": [
    {"phrase":"Valve","target":"hydraulic_valve","actions":["highlight","camera.focus"],"hold":0.4},
    {"phrase":"Lock Links","target":"lock_links","actions":["highlight","camera.focus"],"hold":0.5}
  ]
}
```

This is an illustrative spec, not a validated recording or a model of the actual aircraft. Ensure that actual aligned word boundaries and cue hold times do not cause exclusive-track overlaps. Capture at cue starts, midpoints and ends. Inspect the final video frames; listen to the final audio against visuals and verify the first/last syllable, label placement, language and timing. Regenerate the timeline after every narration change. Use `npm run test:narration` for pure timeline regression tests.
