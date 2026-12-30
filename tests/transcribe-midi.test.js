"use strict";
/* v1.3.0 錄音扒譜＋MIDI 邏輯測試 */
const assert=require("assert");
const m=require("../app.js");
let n=0;const ok=(c,msg)=>{assert(c,msg);n++;};

/* 合成單音音階（正弦＋泛音、衰減包絡） */
function synthScale(midis,sr,dur,gap){
  sr=sr||44100;dur=dur||0.4;gap=gap===undefined?0.08:gap;
  const total=Math.ceil((0.1+midis.length*(dur+gap)+0.1)*sr);
  const buf=new Float32Array(total);
  midis.forEach((midi,i)=>{
    const f=m.midiFreq(midi),st=Math.floor((0.1+i*(dur+gap))*sr);
    for(let j=0;j<dur*sr;j++){
      const t=j/sr,env=Math.min(1,j/1500)*Math.exp(-t*1.1);
      buf[st+j]=0.5*env*(Math.sin(2*Math.PI*f*t)+0.3*Math.sin(4*Math.PI*f*t)+0.12*Math.sin(6*Math.PI*f*t));
    }
  });
  return buf;
}
const sr=44100;
const scale=[60,62,64,65,67,69,71,72];
const notes=m.analyzeNotes(synthScale(scale,sr),sr);
ok(notes.length===scale.length,"scale note count "+notes.length+" "+JSON.stringify(notes));
notes.forEach((note,i)=>{
  ok(note.midi===scale[i],`note ${i} midi ${note.midi}!=${scale[i]}`);
  ok(Math.abs(note.start-(0.1+i*0.48))<0.09,`note ${i} start ${note.start}`);
  ok(note.dur>0.25&&note.dur<0.65,`note ${i} dur ${note.dur}`);
  ok(note.confidence>0.6,`note ${i} conf ${note.confidence}`);
  ok(note.name===m.noteName(scale[i])+String(Math.floor(scale[i]/12)-1),"name "+note.name);
});
/* 低音域（Bass E2 A2 D3 G3） */
const bassNotes=m.analyzeNotes(synthScale([40,45,50,55],sr,0.5,0.1),sr);
ok(bassNotes.map(x=>x.midi).join(",")==="40,45,50,55","bass notes "+JSON.stringify(bassNotes));
/* 高音域 Ukulele */
const ukeNotes=m.analyzeNotes(synthScale([67,69,72,76],sr),sr);
ok(ukeNotes.map(x=>x.midi).join(",")==="67,69,72,76","uke notes "+JSON.stringify(ukeNotes));
/* 靜音唔出假音；純噪聲低信心唔應成串假音 */
ok(m.analyzeNotes(new Float32Array(sr*2),sr).length===0,"silence no notes");
let seed=42;const rng=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
const noise=new Float32Array(sr*2);for(let i=0;i<noise.length;i++)noise[i]=(rng()*2-1)*0.3;
const noiseNotes=m.analyzeNotes(noise,sr);
ok(noiseNotes.length<=3,"noise few/no notes: "+noiseNotes.length);
/* A-B 選段分析：只分析中段 */
const seg=m.analyzeNotes(synthScale(scale,sr),sr,{startSec:0.1+2*0.48,endSec:0.1+5*0.48});
ok(seg.map(x=>x.midi).join(",")==="64,65,67","segment notes "+JSON.stringify(seg));
/* detectPitch 基本 */
for(const midi of [40,55,60,69,76]){
  const f=m.midiFreq(midi),buf=new Float32Array(4096);
  for(let i=0;i<buf.length;i++)buf[i]=0.5*Math.sin(2*Math.PI*f*i/sr);
  const p=m.detectPitch(buf,sr);
  ok(p&&Math.abs(p.freq-f)/f<0.01,`pitch ${midi} ${p&&p.freq} vs ${f}`);
  ok(p.confidence>0.8,"pitch conf "+midi);
}
ok(m.detectPitch(new Float32Array(4096),sr)===null,"silence pitch null");
ok(Math.abs(m.autoCorrelate((()=>{const b=new Float32Array(4096);
  for(let i=0;i<b.length;i++)b[i]=0.5*Math.sin(2*Math.PI*440*i/sr);return b;})(),sr)-440)<5,"autoCorrelate 440");

/* TAB 映射三樂器：音高吻合、最細品位 */
for(const instId of ["guitar","ukulele","bass"]){
  const tuning=m.TUNINGS[m.INSTRUMENTS[instId].defaultTuning].midi;
  const testNotes=instId==="bass"
    ?[{midi:40,start:0,dur:0.4,confidence:0.9},{midi:45,start:0.5,dur:0.4,confidence:0.9},
      {midi:50,start:1,dur:0.4,confidence:0.9},{midi:55,start:1.5,dur:0.4,confidence:0.9}]
    :notes.slice(0,5);
  const tab=m.notesToTab(testNotes,tuning,{bpm:120}); /* step=0.25s */
  ok(tab.placed===testNotes.length,instId+" placed "+tab.placed+"/"+testNotes.length);
  ok(tab.skipped===0,instId+" skipped");
  testNotes.forEach((note,i)=>{
    const col=Math.round((note.start-testNotes[0].start)/0.25);
    let found=null;
    tuning.forEach((open,s)=>{const v=tab.cells[s][col];if(v!==null)found=open+v;});
    ok(found===note.midi,`${instId} tab pitch col${col} ${found}!=${note.midi}`);
  });
}
/* 超出音域移八度 / 跳過計數 */
const shiftTab=m.notesToTab([{midi:96,start:0,dur:0.4,confidence:0.9}],
  m.TUNINGS.standard.midi,{bpm:90});
ok(shiftTab.placed===1&&shiftTab.shifted===1,"octave shift placed");
const emptyTab=m.notesToTab([],m.TUNINGS.standard.midi,{});
ok(emptyTab.steps===16&&emptyTab.placed===0,"empty tab");

/* AB / 速度 clamp */
ok(m.clampRate(0.1)===0.25&&m.clampRate(2)===1.5&&m.clampRate(0.5)===0.5&&m.clampRate("x")===1,"clampRate");
assert.deepStrictEqual(m.clampAB(2,5,10),{a:2,b:5});n++;
assert.deepStrictEqual(m.clampAB(5,2,10),{a:2,b:5});n++;
assert.deepStrictEqual(m.clampAB(-3,99,10),{a:0,b:10});n++;
assert.deepStrictEqual(m.clampAB(null,null,10),{a:null,b:null});n++;
ok(m.clampAB(4,4,10).b>m.clampAB(4,4,10).a,"AB equal widened");

/* ===== MIDI 解析核實 ===== */
function parseMidi(bytes){
  ok(String.fromCharCode(...bytes.slice(0,4))==="MThd","MThd");
  const u16=o=>(bytes[o]<<8)|bytes[o+1];
  const u32=o=>((bytes[o]<<24)|(bytes[o+1]<<16)|(bytes[o+2]<<8)|bytes[o+3])>>>0;
  ok(u32(4)===6,"header len");
  const format=u16(8),ntracks=u16(10),ppq=u16(12);
  let pos=14;const tracks=[];
  for(let t=0;t<ntracks;t++){
    ok(String.fromCharCode(...bytes.slice(pos,pos+4))==="MTrk","MTrk "+t);
    const len=u32(pos+4);pos+=8;
    const end=pos+len;let tick=0;const events=[];
    let running=null;
    while(pos<end){
      /* VLQ */
      let delta=0,b;
      do{b=bytes[pos++];delta=(delta<<7)|(b&0x7f);}while(b&0x80);
      tick+=delta;
      let status=bytes[pos];
      if(status&0x80){pos++;running=status;}else status=running;
      if(status===0xff){
        const type=bytes[pos++];let mlen=0;
        do{b=bytes[pos++];mlen=(mlen<<7)|(b&0x7f);}while(b&0x80);
        events.push({tick,meta:type,data:[...bytes.slice(pos,pos+mlen)]});
        pos+=mlen;
      }else if(status===0xf0||status===0xf7){
        let mlen=0;do{b=bytes[pos++];mlen=(mlen<<7)|(b&0x7f);}while(b&0x80);
        pos+=mlen;
      }else{
        const hi=status&0xf0;
        const dlen=(hi===0xc0||hi===0xd0)?1:2;
        events.push({tick,status,data:[...bytes.slice(pos,pos+dlen)]});
        pos+=dlen;
      }
    }
    ok(pos===end,"track "+t+" exact length");
    tracks.push(events);
  }
  ok(pos===bytes.length,"midi exact total length");
  return{format,ntracks,ppq,tracks};
}
/* VLQ */
assert.deepStrictEqual(m.midiVlq(0),[0]);n++;
assert.deepStrictEqual(m.midiVlq(127),[127]);n++;
assert.deepStrictEqual(m.midiVlq(128),[0x81,0x00]);n++;
assert.deepStrictEqual(m.midiVlq(480),[0x83,0x60]);n++;
assert.deepStrictEqual(m.midiVlq(0x0fffffff),[0x87,0xff,0xff,0xff,0x7f].slice(1).length===4?[0xff,0xff,0xff,0x7f]:[]);n++;
/* 作品 MIDI：format1、tempo、拍號、4 軌+meta、note on/off 配對 */
const work=m.defaultWork("guitar");work.title="Test 測試";work.bpm=120;work.beats=4;
work.tab.cells[0][0]=3;work.tab.cells[1][2]=2;
const parsed=parseMidi(m.workToMidi(work));
ok(parsed.format===1,"format1");
ok(parsed.ppq===480,"ppq480");
ok(parsed.ntracks===5,"work tracks meta+chord+bass+drums+tab = "+parsed.ntracks);
const tempoEv=parsed.tracks[0].find(e=>e.meta===0x51);
ok(tempoEv,"tempo meta");
const mpq=(tempoEv.data[0]<<16)|(tempoEv.data[1]<<8)|tempoEv.data[2];
ok(mpq===500000,"120bpm mpq "+mpq);
const sigEv=parsed.tracks[0].find(e=>e.meta===0x58);
ok(sigEv&&sigEv.data[0]===4&&sigEv.data[1]===2,"time sig 4/4");
for(let t=1;t<parsed.tracks.length;t++){
  const ons=parsed.tracks[t].filter(e=>(e.status&0xf0)===0x90&&e.data[1]>0);
  const offs=parsed.tracks[t].filter(e=>(e.status&0xf0)===0x80);
  ok(ons.length>0,"track "+t+" has notes");
  ok(ons.length===offs.length,`track ${t} on/off ${ons.length}/${offs.length}`);
  ok(parsed.tracks[t].some(e=>e.meta===0x03),"track "+t+" name");
  ok(parsed.tracks[t].some(e=>e.meta===0x2f),"track "+t+" end meta");
}
/* TAB 軌音高正確：低音弦3品=43、A弦2品=47 */
const tabTrack=parsed.tracks[4].filter(e=>(e.status&0xf0)===0x90).map(e=>e.data[0]);
ok(tabTrack.includes(43)&&tabTrack.includes(47),"tab midi pitches "+tabTrack);
/* 鼓軌 channel 9 */
ok(parsed.tracks[3].some(e=>(e.status&0x0f)===9),"drums ch9");
/* 3/4 作品 */
const w34=m.defaultWork("bass");w34.beats=3;w34.bpm=90;
const p34=parseMidi(m.workToMidi(w34));
ok(p34.tracks[0].find(e=>e.meta===0x58).data[0]===3,"time sig 3/4");
const mpq90=p34.tracks[0].find(e=>e.meta===0x51).data;
ok(((mpq90[0]<<16)|(mpq90[1]<<8)|mpq90[2])===Math.round(60000000/90),"90bpm mpq");
/* Loop 模板 MIDI：12-bar blues 12 小節長度 */
const loopParsed=parseMidi(m.loopToMidi(0,"blues12",100,4,"folk"));
ok(loopParsed.ntracks===4,"loop tracks meta+3");
const bassOns=loopParsed.tracks[2].filter(e=>(e.status&0xf0)===0x90);
ok(Math.max(...bassOns.map(e=>e.tick))>=11*4*480,"blues spans 12 bars");
ok(bassOns.some(e=>e.data[0]===36),"blues bass root C2=36");
/* 扒譜 MIDI：音符時間/音高 */
const trParsed=parseMidi(m.notesToMidi(notes,120,"scale"));
ok(trParsed.ntracks===2,"transcription tracks");
const trOns=trParsed.tracks[1].filter(e=>(e.status&0xf0)===0x90);
ok(trOns.length===notes.length,"transcription note count");
ok(trOns[0].tick===0&&trOns[0].data[0]===60,"first note C4 tick0");
ok(Math.abs(trOns[1].tick-Math.round((notes[1].start-notes[0].start)/0.5*480))<=1,"second note tick");
/* 檔名安全 */
ok(m.safeFileName('a/b\\c:d*e?f"g<h>i|j',"x")==="abcdefghij","safe name strips");
ok(m.safeFileName("","fallback")==="fallback","safe name fallback");
ok(m.safeFileName("我的歌","x")==="我的歌","safe name keeps CJK");

console.log(`transcribe-midi tests: ${n} assertions passed`);
