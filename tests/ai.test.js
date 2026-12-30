"use strict";
/* v1.5.0 AI 創作：JSON 解析、樂理驗證/降級、本機生成、Key 剔除、套用作品 */
const assert=require("assert");
const m=require("../app.js");
let n=0;const ok=(c,msg)=>{assert(c,msg);n++;};
const rng=()=>0.42;

/* 音名解析 */
ok(m.parseNoteName("C4")===60,"C4");
ok(m.parseNoteName("F#3")===54,"F#3");
ok(m.parseNoteName("Bb2")===46,"Bb2");
ok(m.parseNoteName("H4")===null,"bad note");
ok(m.parseNoteName("C")===60,"default octave");

/* JSON 抽取：fenced / 前後雜文 / 壞 JSON */
ok(m.extractAiJson('```json\n{"a":1}\n```').a===1,"fenced");
ok(m.extractAiJson('here {"a":2} done').a===2,"embedded");
ok(m.extractAiJson("no json")===null,"no json");
ok(m.extractAiJson("{bad}")===null,"bad json");

/* 本機生成：三樂器 × 小節數，結構完整、唔扮 AI */
for(const inst of ["guitar","ukulele","bass"])for(const bars of [4,8,12,16]){
  const idea=m.localGenerateIdea({mood:"清晨",instrument:inst,key:7,bpm:100,style:"pop",bars,lang:"zh-Hant"},rng);
  ok(idea.source==="local","local source");
  ok(idea.bars.length===bars,"bars "+bars);
  ok(idea.bars.every(b=>m.CHORD_TYPES[b.type]&&b.root>=0&&b.root<=11),"chords valid");
  ok(idea.melody.length>=bars,"melody present");
  ok(idea.melody.every(x=>x.midi>=36&&x.midi<=96&&x.beat<bars*4),"melody range");
  ok(idea.bassline.length===bars,"bassline");
  ok(idea.lyrics.length>=2&&idea.tips.length>=2,"lyrics+tips");
  const w=m.ideaToWork(idea);
  ok(w&&w.bars.length===bars&&w.instrument===inst,"ideaToWork "+inst);
  ok(m.validateWork(w),"work validates");
}

/* AI 正常回覆 */
const good=m.sanitizeAiIdea({title:"晨光",bars:[{root:"C",type:"maj",beats:4},{root:"G",type:"7",beats:4},
  {root:"A",type:"min",beats:4},{root:"F",type:"maj7",beats:4}],
  melody:[{note:"E4",beat:0,dur:0.5},{note:"G4",beat:1,dur:1},{note:"A4",beat:2,dur:0.5}],
  bassline:[{note:"C2",line:"C – G – C"}],lyrics:["原創一句"],tips:["慢練"]},
  {instrument:"guitar",key:0,bars:4,lang:"zh-Hant"},rng);
ok(good.source==="ai","ai source");
ok(good.bars.map(b=>b.name).join(",")==="C,G7,Am,Fmaj7","ai chords "+good.bars.map(b=>b.name));
ok(good.melody[0].midi===64,"ai melody midi");
ok(good.lyrics[0]==="原創一句","ai lyrics kept");

/* AI 亂回覆：壞和弦/壞音/超範圍 -> 修正或降級，唔入亂碼 */
const bad=m.sanitizeAiIdea({title:"x",bars:[{root:"H",type:"weird"},{root:99,type:"maj"}],
  melody:[{note:"Z9",beat:0},{note:"C9",beat:999,dur:99},{midi:20,beat:-5}],
  lyrics:[123,""],tips:"nope"},{instrument:"bass",key:0,bars:4,lang:"en"},rng);
ok(bad.bars.length===4&&bad.bars.every(b=>m.CHORD_TYPES[b.type]),"bad chords downgraded");
ok(bad.melody.every(x=>x.midi>=48&&x.midi<=84&&x.beat>=0&&x.beat<16&&x.dur<=4),"melody clamped");
ok(bad.lyrics.length>=2&&bad.tips.length>=2,"lyrics/tips fallback");
ok(bad.corrected.length>0,"corrected flagged");
const empty=m.sanitizeAiIdea(null,{bars:8},rng);
ok(empty.source==="local"&&empty.bars.length===8,"null -> local");
const strChords=m.sanitizeAiIdea({bars:["C","Am","F","G7"],melody:[{note:"C4",beat:0},{note:"D4",beat:1}]},
  {bars:4},rng);
ok(strChords.bars.map(b=>b.name).join(",")==="C,Am,F,G7","string chords");

/* Prompt：要求純 JSON、原創、唔含 Key */
const pr=m.buildAiPrompt({mood:"雨後",instrument:"ukulele",key:5,bpm:80,style:"folk",bars:8,lang:"zh-Hant"});
ok(/ONLY one JSON/.test(pr.system),"prompt json only");
ok(/never quote existing songs/.test(pr.system),"prompt original");
ok(pr.user.includes("雨後")&&pr.user.includes("8 bars"),"prompt params");
ok(!/api[_-]?key/i.test(pr.system+pr.user),"prompt no key");

/* Key 剔除：匯出遞迴清除 */
const stripped=m.stripSecrets({settings:{lang:"zh-Hant"},ai:{apiKey:"SECRET1",nested:{token:"SECRET2"}},
  works:[{title:"x",password:"SECRET3",authorization:"SECRET4"}],key:"keep-me-not-secret-name"});
const txt=JSON.stringify(stripped);
ok(!txt.includes("SECRET"),"secrets stripped");
ok(stripped.settings.lang==="zh-Hant"&&stripped.works[0].title==="x","data kept");

/* 供應商預設 */
ok(m.AI_PROVIDERS.agnes.model==="agnes-3.0-flash","agnes model");
ok(m.AI_PROVIDERS.agnes.endpoint.startsWith("https://"),"agnes https");

console.log("AI creation tests passed:",n,"assertions");
