"use strict";
/* v1.2.0 Loop＋創作台邏輯測試：進行轉調、12-bar、TAB 音高三樂器、作品序列化/匯入、移調、動機 */
const assert=require("assert");
const m=require("../app.js");
let n=0;const ok=(c,msg)=>{assert(c,msg);n++;};

/* 模板齊全 + 每個調性組成音正確 */
for(const id of ["pop","folk","fifties","jazz251","blues12","andalusian","minorPop"])
  ok(m.LOOP_TEMPLATES[id],"template "+id);
for(let key=0;key<12;key++)for(const id of Object.keys(m.LOOP_TEMPLATES)){
  const chords=m.loopChords(key,id);
  ok(chords.length===m.LOOP_TEMPLATES[id].seq.length,`${id} len`);
  chords.forEach((c,i)=>{
    const [roman,off,type]=m.LOOP_TEMPLATES[id].seq[i];
    ok(c.roman===roman&&c.type===type&&c.root===m.pc(key+off),`${id} key${key} bar${i}`);
    ok(c.name.length>0,"name");
  });
}
/* 12-bar blues 結構：I7×4 IV7×2 I7×2 V7 IV7 I7 V7 */
const blues=m.loopChords(0,"blues12");
ok(blues.length===12,"blues 12 bars");
assert.deepStrictEqual(blues.map(c=>c.roman),
  ["I7","I7","I7","I7","IV7","IV7","I7","I7","V7","IV7","I7","V7"]);n++;
assert.deepStrictEqual(blues.map(c=>c.name),
  ["C7","C7","C7","C7","F7","F7","C7","C7","G7","F7","C7","G7"]);n++;
const bluesG=m.loopChords(7,"blues12");
ok(bluesG[0].name==="G7"&&bluesG[4].name==="C7"&&bluesG[8].name==="D7","blues in G: "+bluesG.map(c=>c.name));
/* Andalusian 小調：Am G F E */
assert.deepStrictEqual(m.loopChords(9,"andalusian").map(c=>c.name),["Am","G","F","E"]);n++;
/* 建議音階 */
ok(m.suggestedScale(0,"blues12").scale==="blues","blues scale");
ok(m.suggestedScale(9,"andalusian").scale==="naturalMinor","minor scale");
ok(m.suggestedScale(0,"pop").scale==="majorPent","pop scale");
/* 風格至少 4 種，節奏型步進合法 */
const styles=Object.keys(m.LOOP_STYLES);
ok(styles.length>=5,"styles>=5: "+styles);
for(const id of styles){
  const st=m.LOOP_STYLES[id];
  for(const part of ["kick","snare","hat","chord","bass"])
    ok(st[part].every(s=>s>=0&&s<16),`${id}.${part} steps in 0..15`);
  ok(st.swing>=0&&st.swing<1,id+" swing range");
}
ok(m.LOOP_STYLES.jazz.swing>0,"jazz swings");
ok(m.LOOP_STYLES.jazz.bassMode==="walking","jazz walking bass");

/* 作品預設/驗證/序列化 roundtrip 三樂器 */
for(const inst of ["guitar","ukulele","bass"]){
  const w=m.defaultWork(inst);
  const v=m.validateWork(JSON.parse(JSON.stringify(w)));
  ok(v&&v.instrument===inst,inst+" work roundtrip");
  ok(v.bars.length===4,inst+" default 4 bars");
  const strings=m.TUNINGS[m.INSTRUMENTS[inst].defaultTuning].midi.length;
  ok(v.tab.cells.length===strings,inst+" tab strings="+strings);
  ok(v.tab.steps===16&&v.tab.cells.every(r=>r.length===16),inst+" tab 16 steps");
}
/* 匯入驗證：啱嘅入、錯嘅拒 */
const good=m.defaultWork("ukulele");good.title="Test";
ok(m.parseWorksImport({works:[good]}).length===1,"import {works}");
ok(m.parseWorksImport(good).length===1,"import single");
ok(m.parseWorksImport([good,good]).length===2,"import array");
ok(m.parseWorksImport({works:[good,{instrument:"piano",bars:[]}]}) .length===1,"bad work filtered");
ok(m.parseWorksImport({nonsense:1})===null,"nonsense rejected");
ok(m.parseWorksImport(null)===null,"null rejected");
ok(m.validateWork({instrument:"guitar",bars:[{root:99,type:"maj"}]})===null,"bad root rejected");
ok(m.validateWork({instrument:"guitar",bars:[{root:0,type:"nope"}]})===null,"bad type rejected");
ok(m.validateWork({instrument:"guitar",bars:[]})===null,"empty bars rejected");
const badTab=m.defaultWork("guitar");badTab.tab.cells[0][0]=99;
ok(m.validateWork(badTab)===null,"bad fret rejected");
const clamp=m.defaultWork("guitar");clamp.bpm=999;clamp.bars[0].beats=99;
const cv=m.validateWork(clamp);
ok(cv.bpm===208&&cv.bars[0].beats===8,"bpm/beats clamped");

/* 移調：+12 不變、+2 正確、來回還原 */
const bars=[{root:0,type:"maj",beats:4},{root:9,type:"min",beats:2},{root:5,type:"maj7",beats:4}];
assert.deepStrictEqual(m.transposeBars(bars,12),bars);n++;
assert.deepStrictEqual(m.transposeBars(bars,2).map(b=>b.root),[2,11,7]);n++;
assert.deepStrictEqual(m.transposeBars(m.transposeBars(bars,5),-5),bars);n++;
ok(m.transposeBars(bars,1)[0].beats===4,"beats preserved");

/* TAB 音高三樂器 */
ok(m.tabMidi(m.TUNINGS.standard.midi,0,0)===40,"guitar low E open");
ok(m.tabMidi(m.TUNINGS.standard.midi,5,12)===76,"guitar high E 12th");
ok(m.tabMidi(m.TUNINGS.ukeGCEA.midi,0,0)===67,"uke G string re-entrant");
ok(m.tabMidi(m.TUNINGS.ukeGCEA.midi,3,3)===72,"uke A string 3rd = C5");
ok(m.tabMidi(m.TUNINGS.bass4.midi,0,0)===28,"bass low E");
ok(m.tabMidi(m.TUNINGS.bass5.midi,0,0)===23,"bass5 low B");
ok(m.tabMidi(m.TUNINGS.bass4.midi,0,null)===null,"null fret");
/* TAB 文字：高音弦在上、品位寫入 */
const tw=m.defaultWork("guitar");tw.title="Riff";tw.tab.cells[5][0]=0;tw.tab.cells[0][4]=3;
const tabText=m.tabToText(tw);
ok(tabText.includes("Riff TAB"),"tab title");
const lines=tabText.split("\n");
ok(lines[1].startsWith("E"),"tab top line high E: "+lines[1]);
ok(lines[6].startsWith("E")&&lines[6].includes("3"),"tab bottom line low E fret3: "+lines[6]);
/* 和弦譜文字 */
const cw=m.defaultWork("guitar");cw.title="Song";cw.notes="hello";
const chart=m.chordChartText(cw);
ok(chart.includes("Song")&&chart.includes("| C | G | Am | F |")&&chart.includes("hello"),"chart text: "+chart);

/* 旋律動機：確定性 rng、音在音階內、4 小節 */
function seeded(seed){let s=seed;return()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648;};}
for(let key=0;key<12;key++)for(const scale of ["majorPent","minorPent","blues","major"]){
  const motif=m.generateMotif(key,scale,seeded(key*7+3));
  ok(motif.length>0&&motif.length<=32,"motif size");
  const pcs=m.scalePcs(key,scale);
  motif.forEach(note=>{
    ok(pcs.includes(m.pc(note.midi)),`motif note in ${scale} key${key}: ${note.midi}`);
    ok(note.bar>=0&&note.bar<4&&note.step>=0&&note.step<8,"motif position");
  });
}
const m1=m.generateMotif(0,"majorPent",seeded(42)),m2=m.generateMotif(0,"majorPent",seeded(42));
assert.deepStrictEqual(m1,m2);n++; /* 同 seed 同動機 */
/* 動機轉 TAB：音高吻合三樂器 */
for(const inst of ["guitar","ukulele","bass"]){
  const tuning=m.TUNINGS[m.INSTRUMENTS[inst].defaultTuning].midi;
  const motif=m.generateMotif(0,"majorPent",seeded(9));
  const tab=m.motifToTab(motif,tuning);
  ok(tab.steps===32&&tab.cells.length===tuning.length,inst+" motif tab shape");
  motif.forEach(note=>{
    const col=note.bar*8+note.step;
    let found=null;
    tab.cells.forEach((row,s)=>{if(row[col]!==null)found=m.tabMidi(tuning,s,row[col]);});
    /* Bass 彈唔到高音時可以缺，但有嘅必須音高啱 */
    if(found!==null)ok(found===note.midi,`${inst} motif tab pitch ${found} vs ${note.midi}`);
    else ok(inst==="bass",inst+" motif note unplayable only allowed on bass");
  });
}
console.log(`STUDIO TEST PASSED (${n} assertions)`);
