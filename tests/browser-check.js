"use strict";
/* Chromium CDP 實測：三尺寸截圖、溢出、主要互動、console error */
const http=require("http"),fs=require("fs"),path=require("path"),{spawn}=require("child_process");
const ROOT=path.join(__dirname,".."),SHOTS=path.join(ROOT,"screenshots");
fs.mkdirSync(SHOTS,{recursive:true});
const MIME={".html":"text/html",".css":"text/css",".js":"text/javascript",".json":"application/json",".webmanifest":"application/manifest+json",".svg":"image/svg+xml",".png":"image/png"};
const server=http.createServer((req,res)=>{
  let p=decodeURIComponent(req.url.split("?")[0]);if(p==="/")p="/index.html";
  const file=path.join(ROOT,p);
  if(!file.startsWith(ROOT)||!fs.existsSync(file)){res.writeHead(404);return res.end("nf");}
  res.writeHead(200,{"Content-Type":MIME[path.extname(file)]||"application/octet-stream"});
  fs.createReadStream(file).pipe(res);
});
const CHROME=process.env.CHROME||"/home/hatch/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell";
let msgId=0;const pending=new Map();const consoleErrors=[];
function send(ws,method,params={}){return new Promise((resolve,reject)=>{
  const id=++msgId;pending.set(id,{resolve,reject});
  ws.send(JSON.stringify({id,method,params}));
});}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const port=server.address().port,url=`http://127.0.0.1:${port}/index.html`;
  const chrome=spawn(CHROME,["--headless","--no-sandbox","--disable-gpu","--remote-debugging-port=9333","--autoplay-policy=no-user-gesture-required","about:blank"],{stdio:"ignore"});
  try{
    let targets=null;
    for(let i=0;i<50;i++){try{targets=await(await fetch("http://127.0.0.1:9333/json/list")).json();break;}catch(e){await sleep(200);}}
    if(!targets)throw new Error("chrome CDP not up");
    const ws=new WebSocket(targets[0].webSocketDebuggerUrl);
    await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
    ws.onmessage=ev=>{
      const m=JSON.parse(ev.data);
      if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);
        m.error?p.reject(new Error(JSON.stringify(m.error))):p.resolve(m.result);}
      if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error")
        consoleErrors.push(m.params.args.map(a=>a.value||a.description||"").join(" "));
      if(m.method==="Runtime.exceptionThrown")
        consoleErrors.push("EXCEPTION: "+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text));
    };
    await send(ws,"Page.enable");await send(ws,"Runtime.enable");
    const evl=async expr=>{
      const r=await send(ws,"Runtime.evaluate",{expression:expr,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw new Error("eval fail: "+expr+" :: "+JSON.stringify(r.exceptionDetails).slice(0,400));
      return r.result.value;
    };
    const shot=async name=>{
      const r=await send(ws,"Page.captureScreenshot",{format:"png"});
      fs.writeFileSync(path.join(SHOTS,name),Buffer.from(r.data,"base64"));
    };
    const checkOverflow=async label=>{
      const o=await evl(`({sw:document.documentElement.scrollWidth,iw:window.innerWidth})`);
      if(o.sw>o.iw+1)throw new Error(`overflow ${label}: scrollWidth=${o.sw} innerWidth=${o.iw}`);
      return o;
    };
    const results=[];
    for(const [w,h,label] of [[390,844,"mobile390"],[834,1112,"tablet834"],[1280,900,"desktop1280"]]){
      await send(ws,"Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:w<600});
      await send(ws,"Page.navigate",{url});await sleep(900);
      await evl(`localStorage.clear();location.reload()`);await sleep(900);
      const title=await evl(`document.title`);
      if(!title.includes("StringPath"))throw new Error("bad title "+title);
      await checkOverflow(label+" today");
      await shot(`${label}-today.png`);
      results.push(`${label} today ok`);
    }
    /* 互動實測（手機尺寸） */
    await send(ws,"Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
    await send(ws,"Page.navigate",{url});await sleep(900);
    const click=async sel=>{const ok=await evl(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(!el)return false;el.click();return true;})()`);
      if(!ok)throw new Error("click not found: "+sel);await sleep(350);};
    // 診斷 8 題
    await click("#diagBtn");
    for(let i=0;i<8;i++)await click("#diagBox [data-diag]");
    const diag=await evl(`document.querySelector('#diagBox').innerText`);
    if(!/L[0-5]/.test(diag))throw new Error("diagnostic no level: "+diag);
    results.push("diagnostic ok: "+diag.split("\n").filter(Boolean).slice(-2).join(" / "));
    // 課程 + 完成一課
    await click('.bottom-nav [data-page="courses"]');
    await checkOverflow("courses");await shot("mobile390-courses.png");
    await click("#lessonList [data-lesson]");
    await click("#lessonDoneBtn");
    const stars=await evl(`JSON.parse(localStorage.getItem('stringpath-hk-v1')).progress.guitar.stars`);
    if(stars<1)throw new Error("stars not saved");
    results.push("lesson complete + stars saved: "+stars);
    // 工具：指板撳格、和弦
    await click('.bottom-nav [data-page="tools"]');
    await checkOverflow("tools fretboard");await shot("mobile390-fretboard.png");
    await click("#toolPanels .fret-cell.root");
    await click('#toolTabs [data-tool="chords"]');
    const diagrams=await evl(`document.querySelectorAll('.diagram').length`);
    if(diagrams<1)throw new Error("no chord diagrams");
    await shot("mobile390-chords.png");results.push("chord diagrams: "+diagrams);
    // 進階模式 -> 辨識/五度圈/進行
    await click("#modeBtn");
    await click('#toolTabs [data-tool="identify"]');
    const idText=await evl(`document.querySelector('#toolPanels').innerText`);
    if(!idText.includes("C"))throw new Error("identify empty");
    await click('#toolTabs [data-tool="circle"]');
    await click('#toolPanels [data-key="7"]');
    await click('#toolTabs [data-tool="progression"]');
    await click("#progPlay");await sleep(600);await click("#progStop");
    await click('#toolTabs [data-tool="tuner"]');
    await click("#toolPanels [data-ref]");
    await click('#toolTabs [data-tool="metronome"]');
    await click("#metroBtn");await sleep(700);await click("#metroBtn");
    await checkOverflow("tools advanced");
    results.push("advanced tools ok (identify/circle/progression/tuner/metronome)");
    // 三樂器切換
    await click('.bottom-nav [data-page="today"]');
    await click('#instSwitch [data-inst="ukulele"]');
    await click('.bottom-nav [data-page="tools"]');
    await click('#toolTabs [data-tool="fretboard"]');
    const ukeRows=await evl(`document.querySelectorAll('table.fret tbody tr').length`);
    if(ukeRows!==4)throw new Error("uke fretboard rows="+ukeRows);
    await shot("mobile390-ukulele.png");
    await click('.bottom-nav [data-page="courses"]');
    const ukeTabs=await evl(`document.querySelectorAll('#levelTabs button').length`);
    const ukeL0=await evl(`document.querySelectorAll('#lessonList .lesson').length`);
    const ukeTotal=await evl(`document.querySelector('#heroStats').innerText`);
    if(ukeTabs!==6||ukeL0!==6)throw new Error(`uke courses tabs=${ukeTabs} L0=${ukeL0}`);
    await checkOverflow("ukulele courses");await sleep(2800);await shot("mobile390-ukulele-courses.png");
    await click('#levelTabs [data-level="L5"]');
    const ukeL5=await evl(`document.querySelectorAll('#lessonList .lesson').length`);
    if(ukeL5!==6)throw new Error("uke L5="+ukeL5);
    await click('.bottom-nav [data-page="today"]');
    const ukeStat=await evl(`document.querySelector('#heroStats').innerText`);
    if(!ukeStat.includes("/36"))throw new Error("uke today total not /36: "+ukeStat);
    await click('#instSwitch [data-inst="bass"]');
    await click('.bottom-nav [data-page="courses"]');
    const bassTabs=await evl(`document.querySelectorAll('#levelTabs button').length`);
    const bassLessons=await evl(`document.querySelectorAll('#lessonList .lesson').length`);
    if(bassTabs!==6||bassLessons!==6)throw new Error(`bass courses tabs=${bassTabs} lessons=${bassLessons}`);
    await checkOverflow("bass courses");await sleep(2800);await shot("mobile390-bass-courses.png");
    await click("#lessonList [data-lesson]");
    const bassDetail=await evl(`document.querySelector('#lessonDetail').innerText`);
    if(!bassDetail.includes("完成標準"))throw new Error("bass lesson done-standard missing");
    await click("#lessonDoneBtn");
    const bassStars=await evl(`JSON.parse(localStorage.getItem('stringpath-hk-v1')).progress.bass.stars`);
    if(bassStars<1)throw new Error("bass stars not saved");
    await click('.bottom-nav [data-page="tools"]');
    await click('#toolTabs [data-tool="chords"]');
    const bassArp=await evl(`!!document.querySelector('#bassArp')`);
    if(!bassArp)throw new Error("bass arpeggio missing");
    await shot("mobile390-bass.png");
    results.push("ukulele/bass 36-lesson L0-L5 courses + bass complete/star + bass arpeggio ok");
    // 舊進度遷移：v1.0.0 index -> v1.1.0，星保留
    await evl(`localStorage.setItem('stringpath-hk-v1',JSON.stringify({settings:{lang:'zh-Hant',mode:'general',font:'standard',hc:false,reduceMotion:false,leftHand:false,instrument:'ukulele'},progress:{guitar:{completed:[0],stars:1,minutes:0,sessions:0,level:null},ukulele:{completed:[0,1,4,5],stars:4,minutes:12,sessions:2,level:null},bass:{completed:[0,5],stars:2,minutes:5,sessions:1,level:null}}}));location.reload()`);
    await sleep(900);
    const mig=await evl(`JSON.parse(localStorage.getItem('stringpath-hk-v1'))`);
    // 注意：遷移在 load 時套用，save 後才寫回；觸發一次儲存
    await click('.bottom-nav [data-page="courses"]');
    await click("#lessonList [data-lesson]");
    const mig2=await evl(`JSON.parse(localStorage.getItem('stringpath-hk-v1'))`);
    const ukeDone=mig2.progress.ukulele.completed.slice().sort((a,b)=>a-b).join(",");
    if(ukeDone!=="0,6,21,34")throw new Error("uke migration="+ukeDone);
    if(mig2.progress.ukulele.stars<4)throw new Error("uke stars lost in migration");
    if(mig2.courseVersion!==2)throw new Error("courseVersion not saved");
    results.push("legacy progress migration ok: uke ["+ukeDone+"] stars="+mig2.progress.ukulele.stars);
    // 練習
    await click('.bottom-nav [data-page="practice"]');
    await checkOverflow("practice");await shot("mobile390-practice.png");
    await click("#earPlay");
    await click("#earCard [data-ear]");
    await click("#changeStart");await sleep(500);

    // v1.2.0 伴奏 Loop（一般模式一掣播）
    await evl(`document.querySelector('#loopCard').scrollIntoView({behavior:'instant'})`);
    await checkOverflow("loop general");await shot("mobile390-loop.png");
    await click("#loopPlayBtn");await sleep(900);
    const loopPlaying=await evl(`window.__sp.loopPlayer.playing`);
    if(!loopPlaying)throw new Error("loop not playing");
    const loopNow=await evl(`document.querySelector('#loopNow').innerText`);
    if(!loopNow||loopNow==="—")throw new Error("loop now chord empty: "+loopNow);
    await click("#loopPlayBtn");await sleep(300);
    const loopStopped=await evl(`!window.__sp.loopPlayer.playing`);
    if(!loopStopped)throw new Error("loop did not stop");
    results.push("backing loop play/stop ok, now="+loopNow);
    // 進階：分軌 + 靜音我嘅軌（Ukulele -> 靜音和弦軌）
    await click("#modeBtn");
    const mixer=await evl(`document.querySelectorAll('#loopCard [data-track]').length`);
    if(mixer!==3)throw new Error("track mixer="+mixer);
    await click("#loopMuteMine");
    const chordMuted=await evl(`!window.__sp.loopCfg.tracks.chord.on && window.__sp.loopCfg.tracks.bass.on`);
    if(!chordMuted)throw new Error("mute-mine failed");
    await evl(`(()=>{const c=document.querySelector('[data-track="chord"]');c.checked=true;c.dispatchEvent(new Event('change'));})()`);
    // 創作台：加和弦、改名、儲存重開
    await evl(`document.querySelector('#studioCard').scrollIntoView({behavior:'instant'})`);
    await sleep(500);await checkOverflow("studio advanced");await shot("mobile390-studio.png");
    const barsBefore=await evl(`document.querySelectorAll('#workBars .pill').length`);
    await evl(`(()=>{document.querySelector('#addBarRoot').value='2';document.querySelector('#addBarType').value='min';})()`);
    await click("#addBarBtn");
    const barsAfter=await evl(`document.querySelectorAll('#workBars .pill').length`);
    if(barsAfter!==barsBefore+1)throw new Error(`add bar ${barsBefore}->${barsAfter}`);
    await evl(`(()=>{const i=document.querySelector('#workTitle');i.value='Test Song';i.dispatchEvent(new Event('input'));i.dispatchEvent(new Event('change'));})()`);
    await sleep(400);
    await evl(`location.reload()`);await sleep(900);
    await click('.bottom-nav [data-page="practice"]');
    const persisted=await evl(`({title:document.querySelector('#workTitle').value,bars:document.querySelectorAll('#workBars .pill').length})`);
    if(persisted.title!=="Test Song"||persisted.bars!==barsAfter)
      throw new Error("work not persisted: "+JSON.stringify(persisted));
    results.push("studio add bar + save/reload persist ok: "+JSON.stringify(persisted));
    // TAB 編輯 + 播放 + 動機
    await evl(`document.querySelector('#studioCard').scrollIntoView({behavior:'instant'})`);
    await click('#studioCard [data-tab="0,0"]');
    await click('#studioCard [data-fretpad="3"]');
    const tabCell=await evl(`document.querySelector('#studioCard [data-tab="0,0"]').innerText`);
    if(tabCell.trim()!=="3")throw new Error("tab cell="+tabCell);
    await click("#tabPlay");await sleep(400);
    await click("#motifGen");
    const motifText=await evl(`document.querySelector('#motifNotes').innerText`);
    if(!motifText||motifText.includes("未有"))throw new Error("motif empty");
    await click("#motifSave");
    const notes=await evl(`document.querySelector('#workNotes').value`);
    if(!notes.includes("🎵"))throw new Error("motif not saved to notes");
    const printText=await evl(`document.querySelector('.print-chart').innerText`);
    if(!printText.includes("Test Song"))throw new Error("print chart missing title");
    await click("#workCopyChart");await sleep(300);
    await click("#workPlayBtn");await sleep(700);
    const workPlaying=await evl(`window.__sp.loopPlayer.playing`);
    if(!workPlaying)throw new Error("work playback not playing");
    await click("#workPlayBtn");await sleep(300);
    if(await evl(`window.__sp.loopPlayer.playing`))throw new Error("work playback did not stop");
    await checkOverflow("studio after edits");
    results.push("TAB edit/play + motif generate/save + print chart + work play/stop ok");
    // v1.3.0 錄音慢速扒譜：注入合成 WAV（C D E G 單音），測波形/AB/慢速/分析/MIDI
    await evl(`document.querySelector('#recordCard').scrollIntoView({behavior:'instant'})`);
    await sleep(400);await checkOverflow("record advanced");await shot("mobile390-record.png");
    const recInjected=await evl(`(async()=>{
      const sr=44100,midis=[60,62,64,67],dur=0.45,gap=0.1;
      const total=Math.ceil((0.1+midis.length*(dur+gap)+0.1)*sr);
      const data=new Float32Array(total);
      midis.forEach((midi,i)=>{const f=440*Math.pow(2,(midi-69)/12),st=Math.floor((0.1+i*(dur+gap))*sr);
        for(let j=0;j<dur*sr;j++){const t=j/sr,env=Math.min(1,j/1500)*Math.exp(-t*1.1);
          data[st+j]=0.5*env*(Math.sin(2*Math.PI*f*t)+0.3*Math.sin(4*Math.PI*f*t));}});
      const buf=new ArrayBuffer(44+total*2),v=new DataView(buf);
      const wstr=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
      wstr(0,"RIFF");v.setUint32(4,36+total*2,true);wstr(8,"WAVEfmt ");
      v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
      v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);
      wstr(36,"data");v.setUint32(40,total*2,true);
      for(let i=0;i<total;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,data[i]))*32767,true);
      await window.__sp.loadAudioBlob(new Blob([buf],{type:"audio/wav"}),"synth-scale.wav");
      return {duration:window.__sp.rec.duration,hasBuffer:!!window.__sp.rec.buffer,
        wave:!!document.querySelector('#recWave')};
    })()`);
    if(!recInjected.hasBuffer||recInjected.duration<2||!recInjected.wave)
      throw new Error("record inject/decode fail: "+JSON.stringify(recInjected));
    await evl(`document.querySelector('#recordCard').scrollIntoView({behavior:'instant'})`);
    await sleep(400);await checkOverflow("record loaded");await shot("mobile390-record.png");
    // 慢速 0.5x + AB
    await evl(`(()=>{const r=document.querySelector('#recRate');r.value='0.5';
      r.dispatchEvent(new Event('input'));})()`);
    const rateOk=await evl(`window.__sp.rec.rate===0.5&&window.__sp.recAudio.playbackRate===0.5`);
    if(!rateOk)throw new Error("slow rate fail");
    await evl(`window.__sp.recAudio.currentTime=0.2`);
    await click("#recSetA");
    await evl(`window.__sp.recAudio.currentTime=1.6`);
    await click("#recSetB");
    const ab=await evl(`({a:window.__sp.rec.a,b:window.__sp.rec.b})`);
    if(!(ab.a>0&&ab.b>ab.a))throw new Error("AB fail "+JSON.stringify(ab));
    await click("#recPlayBtn");await sleep(700);
    const recPlaying=await evl(`!window.__sp.recAudio.paused`);
    if(!recPlaying)throw new Error("record playback not playing");
    await click("#recPlayBtn");await sleep(300);
    if(await evl(`!window.__sp.recAudio.paused`))throw new Error("record playback did not pause");
    // 分析（AB 段內應有 C D E 至少 3 音）
    await click("#recAnalyzeBtn");await sleep(1200);
    const recNotes=await evl(`window.__sp.rec.notes.map(n=>n.midi)`);
    if(recNotes.length<3||recNotes[0]!==60)throw new Error("analyze notes "+JSON.stringify(recNotes));
    const notesUi=await evl(`document.querySelectorAll('#recordCard .note-list .pill').length`);
    if(notesUi!==recNotes.length)throw new Error("notes UI "+notesUi);
    // MIDI 下載邏輯：攔截 createObjectURL 驗證 blob 內容
    await evl(`(()=>{window.__midiBlobs=[];const orig=URL.createObjectURL.bind(URL);
      URL.createObjectURL=b=>{window.__midiBlobs.push(b);return orig(b);};})()`);
    await click("#recMidiBtn");await sleep(300);
    await evl(`document.querySelector('#loopCard').scrollIntoView({behavior:'instant'})`);
    await click("#loopMidiBtn");await sleep(300);
    await evl(`document.querySelector('#studioCard').scrollIntoView({behavior:'instant'})`);
    await click("#workMidi");await sleep(300);
    const midiCheck=await evl(`(async()=>{
      const out=[];
      for(const b of window.__midiBlobs){
        const head=new Uint8Array(await b.slice(0,4).arrayBuffer());
        out.push({type:b.type,size:b.size,head:String.fromCharCode(...head)});
      }
      return out;})()`);
    if(midiCheck.length<3||midiCheck.some(x=>x.head!=="MThd"||x.size<100))
      throw new Error("midi downloads "+JSON.stringify(midiCheck));
    // 存入創作台 TAB 草稿
    await evl(`document.querySelector('#recordCard').scrollIntoView({behavior:'instant'})`);
    const worksBefore=await evl(`window.__sp.getState().works.length`);
    await click("#recSaveTabBtn");await sleep(400);
    const worksAfter=await evl(`window.__sp.getState().works.length`);
    if(worksAfter!==worksBefore+1)throw new Error("save tab work "+worksBefore+"->"+worksAfter);
    // 儲存錄音到 IndexedDB + 列表
    await evl(`document.querySelector('#recordCard').scrollIntoView({behavior:'instant'})`);
    await click("#recSaveLocalBtn");await sleep(800);
    const savedCount=await evl(`document.querySelectorAll('#recordCard [data-recload]').length`);
    if(savedCount<1)throw new Error("saved recording list empty");
    await checkOverflow("record after analyze/save");
    results.push("record slow/AB/play/analyze "+JSON.stringify(recNotes)+" + MIDI x"+midiCheck.length+" + TAB save + IDB save ok");
    // 語言/字體/我的
    await evl(`(()=>{const s=document.querySelector('#langSel');s.value='en';s.dispatchEvent(new Event('change'));})()`);await sleep(400);
    const enNav=await evl(`document.querySelector('.bottom-nav').innerText`);
    if(!enNav.includes("Today"))throw new Error("english UI fail: "+enNav);
    await evl(`(()=>{const s=document.querySelector('#langSel');s.value='zh-Hans';s.dispatchEvent(new Event('change'));})()`);await sleep(400);
    const hansNav=await evl(`document.querySelector('.bottom-nav').innerText`);
    if(!hansNav.includes("练习"))throw new Error("hans UI fail: "+hansNav);
    await evl(`(()=>{const s=document.querySelector('#langSel');s.value='zh-Hant';s.dispatchEvent(new Event('change'));})()`);await sleep(400);
    await click('.bottom-nav [data-page="me"]');
    await evl(`(()=>{const s=document.querySelector('#setFont');s.value='xlarge';s.dispatchEvent(new Event('change'));})()`);await sleep(400);
    await checkOverflow("me xlarge font");await shot("mobile390-me.png");
    await click("#soundTestBtn");
    results.push("language en/hans/hant + xlarge font + me page ok");
    // 平板/桌面工具頁截圖
    for(const [w,h,label] of [[834,1112,"tablet834"],[1280,900,"desktop1280"]]){
      await send(ws,"Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:false});
      await click('.bottom-nav [data-page="tools"]');
      await checkOverflow(label+" tools");
      await shot(`${label}-tools.png`);
    }
    if(consoleErrors.length)throw new Error("console errors: "+consoleErrors.join(" | "));
    results.push("console errors: 0");
    console.log(results.join("\n"));
    console.log("BROWSER CHECK PASSED");
    ws.close();
  }finally{chrome.kill();server.close();}
}
main().catch(e=>{console.error("BROWSER CHECK FAILED:",e.message);process.exit(1);});
