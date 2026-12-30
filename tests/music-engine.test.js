"use strict";
const assert=require("assert");
const E=require("../app.js");
let n=0;const ok=(c,m)=>{assert(c,m);n++;};

/* 音名/頻率 */
ok(E.noteName(60)==="C","middle C");
ok(E.noteName(69)==="A","A4 name");
ok(Math.abs(E.midiFreq(69)-440)<1e-9,"A4=440");
ok(Math.abs(E.midiFreq(60)-261.63)<0.01,"C4 freq");

/* 窮舉 12 根音 × 全部音階 */
for(let root=0;root<12;root++)for(const [k,s] of Object.entries(E.SCALES)){
  const pcs=E.scalePcs(root,k);
  ok(pcs.length===s.steps.length,`${k} length`);
  ok(pcs[0]===root,`${k} root`);
  ok(new Set(pcs).size===pcs.length,`${k} unique pcs root=${root}`);
  s.steps.forEach((st,i)=>ok(pcs[i]===E.pc(root+st),`${k} step ${i}`));
}
ok(JSON.stringify(E.scalePcs(0,"major"))===JSON.stringify([0,2,4,5,7,9,11]),"C major");
ok(JSON.stringify(E.scalePcs(9,"minorPent"))===JSON.stringify([9,0,2,4,7]),"A minor pent");
ok(JSON.stringify(E.scalePcs(2,"dorian"))===JSON.stringify([2,4,5,7,9,11,0]),"D dorian");

/* 窮舉 12 根音 × 全部和弦公式 */
for(let root=0;root<12;root++)for(const [k,c] of Object.entries(E.CHORD_TYPES)){
  const pcs=E.chordPcs(root,k);
  ok(pcs.includes(root),`${k} contains root`);
  c.steps.forEach(st=>ok(pcs.includes(E.pc(root+st)),`${k} step ${st} root=${root}`));
}
ok(E.chordName(0,"maj")==="C","C name");
ok(E.chordName(9,"min")==="Am","Am name");
ok(E.chordName(7,"7")==="G7","G7 name");
ok(E.chordName(10,"maj",true)==="Bb","Bb flat name");

/* 三樂器調弦音高 */
ok(JSON.stringify(E.TUNINGS.standard.midi)==="[40,45,50,55,59,64]","guitar standard");
ok(JSON.stringify(E.TUNINGS.ukeGCEA.midi)==="[67,60,64,69]","uke GCEA re-entrant");
ok(JSON.stringify(E.TUNINGS.ukeLowG.midi)==="[55,60,64,69]","uke low G");
ok(JSON.stringify(E.TUNINGS.ukeD.midi)==="[69,62,66,71]","uke D tuning");
ok(JSON.stringify(E.TUNINGS.bass4.midi)==="[28,33,38,43]","bass EADG");
ok(JSON.stringify(E.TUNINGS.bass5.midi)==="[23,28,33,38,43]","bass 5 BEADG");
ok(E.INSTRUMENTS.guitar.strings===6&&E.INSTRUMENTS.ukulele.strings===4&&E.INSTRUMENTS.bass.strings===4,"instrument strings");

/* 和弦按法：全部根音×種類×結他/Ukulele，組成音必須正確、跨度<=4 */
for(const tuningKey of ["standard","ukeGCEA","ukeLowG"]){
  const tuning=E.TUNINGS[tuningKey].midi;
  for(let root=0;root<12;root++)for(const type of Object.keys(E.CHORD_TYPES)){
    const vs=E.findVoicings(root,type,tuning,3);
    ok(vs.length>=1,`voicing exists ${tuningKey} ${root} ${type}`);
    const want=new Set(E.chordPcs(root,type));
    for(const v of vs){
      ok(v.frets.length===tuning.length,"voicing string count");
      const sounded=v.frets.map((f,s)=>f<0?null:tuning[s]+f).filter(x=>x!==null);
      ok(sounded.length>=3,"at least 3 strings sound");
      sounded.forEach(m=>ok(want.has(E.pc(m)),`voicing note in chord ${tuningKey} ${root} ${type} frets=${v.frets}`));
      const fretted=v.frets.filter(f=>f>0);
      if(fretted.length)ok(Math.max(...fretted)-Math.min(...fretted)<=3,"span <=4 frets");
    }
  }
}
/* 已知常用按法組成音核實（結他 C x32010、G 320003、Am x02210；Ukulele C 0003、Am 2000、F 2010、G7 0212） */
function pcsOf(frets,tuning){return [...new Set(frets.map((f,s)=>f<0?null:E.pc(tuning[s]+f)).filter(x=>x!==null))].sort((a,b)=>a-b);}
ok(JSON.stringify(pcsOf([-1,3,2,0,1,0],E.TUNINGS.standard.midi))===JSON.stringify([0,4,7]),"guitar C shape");
ok(JSON.stringify(pcsOf([3,2,0,0,0,3],E.TUNINGS.standard.midi))===JSON.stringify([2,7,11]),"guitar G shape");
ok(JSON.stringify(pcsOf([-1,0,2,2,1,0],E.TUNINGS.standard.midi))===JSON.stringify([0,4,9]),"guitar Am shape");
ok(JSON.stringify(pcsOf([0,0,0,3],E.TUNINGS.ukeGCEA.midi))===JSON.stringify([0,4,7]),"uke C shape");
ok(JSON.stringify(pcsOf([2,0,0,0],E.TUNINGS.ukeGCEA.midi))===JSON.stringify([0,4,9]),"uke Am shape");
ok(JSON.stringify(pcsOf([2,0,1,0],E.TUNINGS.ukeGCEA.midi))===JSON.stringify([0,5,9]),"uke F shape");
ok(JSON.stringify(pcsOf([0,2,1,2],E.TUNINGS.ukeGCEA.midi))===JSON.stringify([2,5,7,11]),"uke G7 shape");

/* 辨識 */
let r=E.identifyChord([-1,3,2,0,1,0],E.TUNINGS.standard.midi);
ok(r[0].name==="C","identify guitar C, got "+(r[0]&&r[0].name));
r=E.identifyChord([0,0,0,3],E.TUNINGS.ukeGCEA.midi);
ok(r.some(x=>x.name==="C"),"identify uke C");
r=E.identifyChord([2,0,0,0],E.TUNINGS.ukeGCEA.midi);
ok(r.some(x=>x.name==="Am/C"),"identify uke Am/C (re-entrant bass is C)");
r=E.identifyChord([3,2,0,0,0,3],E.TUNINGS.standard.midi);
ok(r[0].name==="G","identify guitar G");
r=E.identifyChord([-1,-1,-1,-1,-1,-1],E.TUNINGS.standard.midi);
ok(r.length===0,"identify silence empty");
/* 辨識窮舉：每個和弦取一個按法，辨識結果必須包含正確名稱（或 slash 版） */
for(let root=0;root<12;root++)for(const type of Object.keys(E.CHORD_TYPES)){
  const v=E.findVoicings(root,type,E.TUNINGS.standard.midi,1)[0];
  const names=E.identifyChord(v.frets,E.TUNINGS.standard.midi).map(x=>x.name);
  const base=E.chordName(root,type);
  ok(names.some(nm=>nm===base||nm.startsWith(base+"/")),`identify roundtrip ${base} frets=${v.frets} got ${names}`);
}

/* 五度圈 */
ok(E.FIFTHS.length===12&&new Set(E.FIFTHS).size===12,"fifths 12 unique");
for(let i=0;i<12;i++)ok(E.pc(E.FIFTHS[(i+1)%12]-E.FIFTHS[i])===7,"fifth step "+i);
ok(E.KEY_SIG[0]==="0"&&E.KEY_SIG[7]==="1#"&&E.KEY_SIG[5]==="1b","key signatures");
for(let key=0;key<12;key++){
  const d=E.diatonicChords(key);
  ok(d.length===7,"diatonic 7");
  ok(d[0].root===key&&d[0].type==="maj","I chord");
  ok(d[5].root===E.pc(key+9)&&d[5].type==="min","vi chord");
  d.forEach(c=>E.chordPcs(c.root,c.type).forEach(p=>ok(E.scalePcs(key,"major").includes(p),"diatonic notes in key")));
}
ok(E.diatonicChords(0).map(c=>c.name).join(" ")==="C Dm Em F G Am Bdim","C diatonic names");
ok(E.diatonicChords(7).map(c=>c.name).join(" ")==="G Am Bm C D Em F#dim","G diatonic names");

/* 進行與轉調 */
for(let key=0;key<12;key++)for(const style of Object.keys(E.PROGRESSIONS)){
  const seq=E.progressionInKey(key,style);
  ok(seq.length===4,"progression length");
  seq.forEach(c=>ok(c.root>=0&&c.root<12,"progression root range"));
}
ok(E.progressionInKey(0,"pop").map(c=>c.name).join("-")==="C-G-Am-F","pop in C");
ok(E.progressionInKey(2,"pop").map(c=>c.name).join("-")==="D-A-Bm-G","pop in D (transpose)");
ok(E.progressionInKey(0,"jazz").map(c=>c.name).join("-")==="Dm7-G7-Cmaj7-Am7","jazz in C");
ok(E.transposeChordName(0,"maj",2)==="D","transpose C->D");
ok(E.transposeChordName(9,"min",3)==="Cm","transpose Am->Cm");

/* Bass 琶音組成音 */
for(let root=0;root<12;root++){
  ok(JSON.stringify(E.chordPcs(root,"maj"))===JSON.stringify([root,E.pc(root+4),E.pc(root+7)]),"bass maj arpeggio "+root);
  ok(JSON.stringify(E.chordPcs(root,"min"))===JSON.stringify([root,E.pc(root+3),E.pc(root+7)]),"bass min arpeggio "+root);
}
ok(E.TUNINGS.bass4.midi[0]===28&&Math.abs(E.midiFreq(28)-41.2)<0.1,"bass low E freq");

console.log(`ALL TESTS PASSED: ${n} assertions`);
