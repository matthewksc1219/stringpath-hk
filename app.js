"use strict";
/* ===== 弦途 StringPath HK — 共用音樂引擎（指板/和弦/辨識/五度圈/進行/訓練共用） ===== */
const NOTE_NAMES=["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
const FLAT_NAMES=["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
const pc=n=>((n%12)+12)%12;
const noteName=(midi,flat)=> (flat?FLAT_NAMES:NOTE_NAMES)[pc(midi)];
const midiFreq=m=>440*Math.pow(2,(m-69)/12);
const SCALES={
  major:{zh:"大調",hans:"大调",en:"Major",steps:[0,2,4,5,7,9,11],deg:["1","2","3","4","5","6","7"]},
  naturalMinor:{zh:"自然小調",hans:"自然小调",en:"Natural minor",steps:[0,2,3,5,7,8,10],deg:["1","2","b3","4","5","b6","b7"]},
  majorPent:{zh:"大調五聲音階",hans:"大调五声音阶",en:"Major pentatonic",steps:[0,2,4,7,9],deg:["1","2","3","5","6"]},
  minorPent:{zh:"小調五聲音階",hans:"小调五声音阶",en:"Minor pentatonic",steps:[0,3,5,7,10],deg:["1","b3","4","5","b7"]},
  blues:{zh:"藍調音階",hans:"蓝调音阶",en:"Blues",steps:[0,3,5,6,7,10],deg:["1","b3","4","b5","5","b7"]},
  dorian:{zh:"Dorian 調式",hans:"Dorian 调式",en:"Dorian",steps:[0,2,3,5,7,9,10],deg:["1","2","b3","4","5","6","b7"]},
  mixolydian:{zh:"Mixolydian 調式",hans:"Mixolydian 调式",en:"Mixolydian",steps:[0,2,4,5,7,9,10],deg:["1","2","3","4","5","6","b7"]},
  harmonicMinor:{zh:"和聲小調",hans:"和声小调",en:"Harmonic minor",steps:[0,2,3,5,7,8,11],deg:["1","2","b3","4","5","b6","7"]}
};
const CHORD_TYPES={
  maj:{suffix:"",steps:[0,4,7],formula:"1-3-5"},
  min:{suffix:"m",steps:[0,3,7],formula:"1-b3-5"},
  "7":{suffix:"7",steps:[0,4,7,10],formula:"1-3-5-b7"},
  maj7:{suffix:"maj7",steps:[0,4,7,11],formula:"1-3-5-7"},
  min7:{suffix:"m7",steps:[0,3,7,10],formula:"1-b3-5-b7"},
  m7b5:{suffix:"m7b5",steps:[0,3,6,10],formula:"1-b3-b5-b7"},
  dim:{suffix:"dim",steps:[0,3,6],formula:"1-b3-b5"},
  aug:{suffix:"aug",steps:[0,4,8],formula:"1-3-#5"},
  sus2:{suffix:"sus2",steps:[0,2,7],formula:"1-2-5"},
  sus4:{suffix:"sus4",steps:[0,5,7],formula:"1-4-5"},
  add9:{suffix:"add9",steps:[0,4,7,14],formula:"1-3-5-9"},
  "9":{suffix:"9",steps:[0,4,7,10,14],formula:"1-3-5-b7-9"}
};
const TUNINGS={
  standard:{zh:"標準 EADGBE",hans:"标准 EADGBE",en:"Standard EADGBE",midi:[40,45,50,55,59,64]},
  dropD:{zh:"Drop D",hans:"Drop D",en:"Drop D",midi:[38,45,50,55,59,64]},
  openG:{zh:"Open G",hans:"Open G",en:"Open G",midi:[38,43,50,55,59,62]},
  dadgad:{zh:"DADGAD",hans:"DADGAD",en:"DADGAD",midi:[38,45,50,55,57,62]},
  halfDown:{zh:"降半音 Eb",hans:"降半音 Eb",en:"Half step down",midi:[39,44,49,54,58,63]},
  ukeGCEA:{zh:"標準 GCEA",hans:"标准 GCEA",en:"Standard GCEA",midi:[67,60,64,69]},
  ukeLowG:{zh:"低音 G",hans:"低音 G",en:"Low G",midi:[55,60,64,69]},
  ukeD:{zh:"D 調 ADF#B",hans:"D 调 ADF#B",en:"D tuning ADF#B",midi:[69,62,66,71]},
  bass4:{zh:"4 弦 EADG",hans:"4 弦 EADG",en:"4-string EADG",midi:[28,33,38,43]},
  bass5:{zh:"5 弦 BEADG",hans:"5 弦 BEADG",en:"5-string BEADG",midi:[23,28,33,38,43]},
  bassDropD:{zh:"Drop D DADG",hans:"Drop D DADG",en:"Drop D DADG",midi:[26,33,38,43]}
};
/* 樂器設定：引擎以 strings/tuning/fretCount 驅動，日後加其他樂器唔使重寫（第一版只交付結他） */
const INSTRUMENTS={
  guitar:{id:"guitar",zh:"結他",hans:"吉他",en:"Guitar",strings:6,fretCount:15,defaultTuning:"standard",tunings:["standard","dropD","openG","dadgad","halfDown"],displayReverse:true},
  ukulele:{id:"ukulele",zh:"Ukulele",hans:"Ukulele",en:"Ukulele",strings:4,fretCount:15,defaultTuning:"ukeGCEA",tunings:["ukeGCEA","ukeLowG","ukeD"],displayReverse:false},
  bass:{id:"bass",zh:"Bass",hans:"Bass",en:"Bass",strings:4,fretCount:15,defaultTuning:"bass4",tunings:["bass4","bass5","bassDropD"],displayReverse:true}
};
function scalePcs(rootPc,scaleKey){return SCALES[scaleKey].steps.map(s=>pc(rootPc+s));}
function chordPcs(rootPc,typeKey){return [...new Set(CHORD_TYPES[typeKey].steps.map(s=>pc(rootPc+s)))];}
function chordName(rootPc,typeKey,flat){return noteName(rootPc,flat)+CHORD_TYPES[typeKey].suffix;}
/* 和弦按法搜尋：只接受組成音、跨度<=4格（空弦除外）、盡量齊音；唔符合就唔顯示 */
function findVoicings(rootPc,typeKey,tuningMidi,limit){
  limit=limit||3;
  const want=chordPcs(rootPc,typeKey), wantSet=new Set(want), results=[];
  for(let base=0;base<=12;base++){
    const opts=tuningMidi.map(open=>{
      const o=[-1];
      if(wantSet.has(pc(open)))o.push(0);
      for(let f=Math.max(1,base);f<=base+3&&f<=15;f++)if(wantSet.has(pc(open+f)))o.push(f);
      return [...new Set(o)];
    });
    const cur=new Array(tuningMidi.length);
    (function rec(i){
      if(i===tuningMidi.length){
        const sounded=cur.map((f,s)=>f<0?null:tuningMidi[s]+f).filter(x=>x!==null);
        if(sounded.length<3)return;
        const pcs=[...new Set(sounded.map(pc))];
        const cover=want.filter(w=>pcs.includes(w)).length;
        if(cover<Math.min(want.length,3))return;
        const fretted=cur.filter(f=>f>0);
        const span=fretted.length?Math.max(...fretted)-Math.min(...fretted):0;
        if(span>3)return;
        const bassPc=pc(Math.min(...sounded));
        let interiorMute=0,seen=false;
        for(const f of cur){if(f>=0)seen=true;else if(seen)interiorMute++;}
        const score=cover*20+sounded.length*3+(bassPc===rootPc?12:0)-span*2-base*2.4-interiorMute*4-(tuningMidi.length-sounded.length)*2;
        results.push({frets:[...cur],score,bassPc,pcs});
        return;
      }
      for(const f of opts[i]){cur[i]=f;rec(i+1);}
    })(0);
  }
  results.sort((a,b)=>b.score-a.score);
  const out=[],seen=new Set();
  for(const r of results){
    const k=r.frets.join(",");
    if(seen.has(k))continue;
    seen.add(k);out.push(r);
    if(out.length>=limit)break;
  }
  return out;
}
/* 和弦辨識：frets 低音弦->高音弦，-1不彈 */
function identifyChord(frets,tuningMidi){
  const sounded=frets.map((f,s)=>f<0?null:tuningMidi[s]+f).filter(x=>x!==null);
  if(sounded.length<2)return[];
  const pcs=[...new Set(sounded.map(pc))], bassPc=pc(Math.min(...sounded)), out=[];
  for(let root=0;root<12;root++)for(const tk of Object.keys(CHORD_TYPES)){
    const want=chordPcs(root,tk);
    if(!pcs.every(p=>want.includes(p)))continue;
    const exact=want.length===pcs.length;
    const missing=want.filter(w=>!pcs.includes(w));
    if(!exact&&!(missing.length===1&&missing[0]===pc(root+7)))continue; /* 只容許缺五音 */
    let score=(exact?100:70)+(root===bassPc?15:0)+pcs.length;
    out.push({root,type:tk,name:chordName(root,tk)+(bassPc!==root?"/"+noteName(bassPc):""),exact,bassPc,score,pcs});
  }
  return out.sort((a,b)=>b.score-a.score);
}
/* 五度圈 */
const FIFTHS=[0,7,2,9,4,11,6,1,8,3,10,5]; /* C G D A E B F# Db Ab Eb Bb F */
const KEY_SIG={0:"0",7:"1#",2:"2#",9:"3#",4:"4#",11:"5#",6:"6#",1:"5b",8:"4b",3:"3b",10:"2b",5:"1b"};
const FLAT_KEYS=new Set([5,10,3,8,1]);
function diatonicChords(keyPc){
  const deg=[["I",0,"maj"],["ii",2,"min"],["iii",4,"min"],["IV",5,"maj"],["V",7,"maj"],["vi",9,"min"],["vii°",11,"dim"]];
  const flat=FLAT_KEYS.has(keyPc);
  return deg.map(([roman,off,type])=>({roman,root:pc(keyPc+off),type,name:chordName(pc(keyPc+off),type,flat)}));
}
const PROGRESSIONS={
  pop:{zh:"流行 Pop",hans:"流行 Pop",en:"Pop",seq:[["I",0,"maj"],["V",7,"maj"],["vi",9,"min"],["IV",5,"maj"]]},
  folk:{zh:"民謠 Folk",hans:"民谣 Folk",en:"Folk",seq:[["I",0,"maj"],["IV",5,"maj"],["V",7,"maj"],["I",0,"maj"]]},
  ballad:{zh:"抒情 Ballad",hans:"抒情 Ballad",en:"Ballad",seq:[["vi",9,"min"],["IV",5,"maj"],["I",0,"maj"],["V",7,"maj"]]},
  jazz:{zh:"爵士 ii-V-I",hans:"爵士 ii-V-I",en:"Jazz ii–V–I",seq:[["ii",2,"min7"],["V",7,"7"],["Imaj7",0,"maj7"],["vi",9,"min7"]]},
  blues:{zh:"藍調 Blues",hans:"蓝调 Blues",en:"Blues",seq:[["I7",0,"7"],["IV7",5,"7"],["I7",0,"7"],["V7",7,"7"]]}
};
function progressionInKey(keyPc,styleKey){
  const flat=FLAT_KEYS.has(keyPc);
  return PROGRESSIONS[styleKey].seq.map(([roman,off,type])=>({roman,root:pc(keyPc+off),type,name:chordName(pc(keyPc+off),type,flat)}));
}
function transposeChordName(rootPc,typeKey,semitones,flat){return chordName(pc(rootPc+semitones),typeKey,flat);}
if(typeof module!=="undefined"&&module.exports){
  module.exports={INSTRUMENTS,NOTE_NAMES,pc,noteName,midiFreq,SCALES,CHORD_TYPES,TUNINGS,scalePcs,chordPcs,chordName,findVoicings,identifyChord,FIFTHS,KEY_SIG,diatonicChords,PROGRESSIONS,progressionInKey,transposeChordName};
}

/* ===== 三語介面 ===== */
const I18N={
"zh-Hant":{skip:"跳到主要內容",appName:"弦途 StringPath HK",tagline:"結他・Ukulele・Bass 學習",language:"語言",
todayEyebrow:"今日練習",todayTitle:"唔使練好耐，練得啱就得",todaySub:"先調音，跟住做一個小目標。完成一小步，已經係進步。",
startToday:"開始今日練習",diagnostic:"程度診斷",todayPlan:"今日計劃",quickTools:"常用工具",proCorner:"專業角落",
proCornerText:"進階模式可以睇齊調式、延伸和弦、進行分析同全部參數。慢慢嚟，唔使一次過學晒。",openProgression:"開和弦進行",
courses:"課程路線",coursesLede:"L0 至 L5，每級 6 課。唔識唔緊要，一課一小步；識嘅可以跳去啱自己嘅級別。",
tools:"工具箱",toolsLede:"全部喺你部裝置入面運作，唔上傳任何錄音或資料。",
practice:"練習室",practiceLede:"短時間、專心練一個目標。攰就休息，唔扣星、唔排名。",
me:"我的弦途",privacyTitle:"私隱與離線",
privacyText:"冇廣告、冇追蹤、唔使開戶口。進度、作品同你主動儲存嘅錄音只存喺呢部裝置，唔會上傳；調音同扒譜分析只喺本機進行。首次開啟需要網絡載入，之後基本功能可離線使用。",
versionText:"版本 v1.2.0 商標未正式查冊",
navToday:"今日",navCourses:"課程",navTools:"工具",navPractice:"練習",navMe:"我的",
general:"一般模式",advanced:"進階模式",stars:"成就星",doneLessons:"完成課程",practiceMin:"練習分鐘",level:"建議級別",
min:"分鐘",open:"開啟",completed:"已完成",markDone:"完成呢課",undoDone:"取消完成",goal:"學習目標",steps:"步驟",
practiceTask:"練習",mistake:"常見錯誤",doneStandard:"完成標準",readAloud:"朗讀呢課",stopRead:"停止朗讀",
diagTitle:"程度診斷（8 題）",diagIntro:"照實揀就得，冇啱錯、唔扣分。結果只係幫你揀起點。",
diagResult:"建議你由呢度開始",diagAgain:"再做一次",next:"下一題",
root:"根音",scale:"音階／調式",tuning:"調弦",showNote:"顯示音名",showInterval:"顯示音程",leftHand:"左手模式",
chordType:"和弦種類",notes:"組成音",formula:"公式",voicings:"可彈按法",strum:"掃弦播放",arp:"分解播放",
identifyHint:"逐弦揀不彈、空弦或品格，系統會辨識和弦。",mute:"不彈",openString:"空弦",fret:"品",
possible:"可能名稱",exactMatch:"完全吻合",missingFifth:"缺五音",bass:"低音",play:"播放",stop:"停止",
key:"調",keySig:"調號",relMinor:"關係小調",diatonic:"順階和弦",style:"風格",transpose:"轉調",
tuner:"調音器",tunerHint:"先撳參考音跟住調；或者開咪高峰即時睇音高。咪高峰只喺本機分析，唔上傳。",
refTone:"參考音",micStart:"開咪高峰調音",micStop:"停止咪高峰",micDenied:"未能使用咪高峰：可能未俾權限，或者瀏覽器不支援。可以改用參考音調音。",
micUnsupported:"呢個瀏覽器不支援咪高峰音高偵測，請用參考音。",listening:"聆聽中…彈一條弦",inTune:"啱音",sharp:"偏高",flat:"偏低",
metronome:"節拍器",bpm:"速度 BPM",beats:"每小節拍數",subdiv:"細分",tap:"Tap 測速",start:"開始",pause:"暫停",
earTitle:"聽力訓練",earInterval:"聽音程",earChord:"聽和弦品質",playQuestion:"播放題目",correct:"啱喇，好好！",tryAgain:"未啱，唔緊要，再聽多次慢慢揀。",
fretTitle:"指板訓練",fretFind:"找音",fretName:"辨音",score:"今次答啱",
timerTitle:"專注計時器",timerHint:"揀時間，專心練一個目標。完咗會自動記錄分鐘。",finishEarly:"提早完成並記錄",
changeTitle:"和弦轉換訓練",chordA:"和弦 A",chordB:"和弦 B",cycles:"完成來回次數",recordSession:"記錄今次練習",
progress:"我的進度",settings:"設定",fontSize:"字體大小",fontStd:"標準",fontLarge:"大",fontXLarge:"特大",
highContrast:"高對比",reduceMotion:"減少動畫",mode:"模式",soundTest:"聲音測試",soundOk:"聽到琶音就代表聲音正常。記得檢查裝置靜音掣同音量。",
installTitle:"加到主畫面",installText:"iPhone／iPad：用 Safari 開啟，撳分享掣，再揀「加至主畫面」。Android：用 Chrome 撳選單，揀「安裝應用程式」或「加至主畫面」。之後可以全屏開啟，基本功能離線可用。",
installBtn:"安裝 WebApp",dataTitle:"資料備份",exportBtn:"匯出 JSON",importBtn:"匯入 JSON",resetBtn:"重設全部進度",
resetConfirm:"確定重設全部進度同設定？呢個動作唔可以還原。",importOk:"匯入成功",importBad:"檔案格式唔啱，未有改動任何資料。",
saved:"已儲存",todayDone:"今日計劃完成，好好休息下。",welcomeBack:"繼續你嘅弦途",
toolFretboard:"全指板",toolChords:"和弦探索",toolIdentify:"和弦辨識",toolCircle:"五度圈",toolProgression:"和弦進行",toolTuner:"調音器",toolMetronome:"節拍器",
planTune:"調音熱身",planTuneD:"用調音器逐弦調準，再輕輕掃一次。",planLesson:"今日一課",planEar:"聽力小練習",planEarD:"聽 5 題音程，唔使急。",planChange:"和弦轉換",planChangeD:"兩個和弦慢慢來回，準過快。"},
"zh-Hans":{skip:"跳到主要内容",appName:"弦途 StringPath HK",tagline:"吉他・Ukulele・Bass 学习",language:"语言",
todayEyebrow:"今日练习",todayTitle:"不用练很久，练得对就好",todaySub:"先调音，然后做一个小目标。完成一小步，已经是进步。",
startToday:"开始今日练习",diagnostic:"程度诊断",todayPlan:"今日计划",quickTools:"常用工具",proCorner:"专业角落",
proCornerText:"进阶模式可以看齐调式、延伸和弦、进行分析和全部参数。慢慢来，不用一次学完。",openProgression:"打开和弦进行",
courses:"课程路线",coursesLede:"L0 至 L5，每级 6 课。不懂不要紧，一课一小步；懂的可以跳到适合自己的级别。",
tools:"工具箱",toolsLede:"全部在你的装置内运作，不上传任何录音或资料。",
practice:"练习室",practiceLede:"短时间、专心练一个目标。累了就休息，不扣星、不排名。",
me:"我的弦途",privacyTitle:"隐私与离线",
privacyText:"没有广告、没有追踪、不用开账户。进度、作品和你主动储存的录音只存在这部装置，不会上传；调音和扒谱分析只在本机进行。首次开启需要网络载入，之后基本功能可离线使用。",
versionText:"版本 v1.2.0 商标未正式查册",
navToday:"今日",navCourses:"课程",navTools:"工具",navPractice:"练习",navMe:"我的",
general:"一般模式",advanced:"进阶模式",stars:"成就星",doneLessons:"完成课程",practiceMin:"练习分钟",level:"建议级别",
min:"分钟",open:"开启",completed:"已完成",markDone:"完成这课",undoDone:"取消完成",goal:"学习目标",steps:"步骤",
practiceTask:"练习",mistake:"常见错误",doneStandard:"完成标准",readAloud:"朗读这课",stopRead:"停止朗读",
diagTitle:"程度诊断（8 题）",diagIntro:"如实选就好，没有对错、不扣分。结果只是帮你选起点。",
diagResult:"建议你由这里开始",diagAgain:"再做一次",next:"下一题",
root:"根音",scale:"音阶／调式",tuning:"调弦",showNote:"显示音名",showInterval:"显示音程",leftHand:"左手模式",
chordType:"和弦种类",notes:"组成音",formula:"公式",voicings:"可弹按法",strum:"扫弦播放",arp:"分解播放",
identifyHint:"逐弦选不弹、空弦或品格，系统会辨识和弦。",mute:"不弹",openString:"空弦",fret:"品",
possible:"可能名称",exactMatch:"完全吻合",missingFifth:"缺五音",bass:"低音",play:"播放",stop:"停止",
key:"调",keySig:"调号",relMinor:"关系小调",diatonic:"顺阶和弦",style:"风格",transpose:"转调",
tuner:"调音器",tunerHint:"先按参考音跟着调；或者开麦克风即时看音高。麦克风只在本机分析，不上传。",
refTone:"参考音",micStart:"开麦克风调音",micStop:"停止麦克风",micDenied:"未能使用麦克风：可能未给权限，或者浏览器不支持。可以改用参考音调音。",
micUnsupported:"这个浏览器不支持麦克风音高侦测，请用参考音。",listening:"聆听中…弹一条弦",inTune:"音准了",sharp:"偏高",flat:"偏低",
metronome:"节拍器",bpm:"速度 BPM",beats:"每小节拍数",subdiv:"细分",tap:"Tap 测速",start:"开始",pause:"暂停",
earTitle:"听力训练",earInterval:"听音程",earChord:"听和弦品质",playQuestion:"播放题目",correct:"对了，很好！",tryAgain:"未对，不要紧，再听多次慢慢选。",
fretTitle:"指板训练",fretFind:"找音",fretName:"辨音",score:"这次答对",
timerTitle:"专注计时器",timerHint:"选时间，专心练一个目标。完了会自动记录分钟。",finishEarly:"提早完成并记录",
changeTitle:"和弦转换训练",chordA:"和弦 A",chordB:"和弦 B",cycles:"完成来回次数",recordSession:"记录这次练习",
progress:"我的进度",settings:"设定",fontSize:"字体大小",fontStd:"标准",fontLarge:"大",fontXLarge:"特大",
highContrast:"高对比",reduceMotion:"减少动画",mode:"模式",soundTest:"声音测试",soundOk:"听到琶音就代表声音正常。记得检查装置静音键和音量。",
installTitle:"加到主画面",installText:"iPhone／iPad：用 Safari 开启，按分享键，再选「加至主画面」。Android：用 Chrome 按选单，选「安装应用程序」或「加至主画面」。之后可以全屏开启，基本功能离线可用。",
installBtn:"安装 WebApp",dataTitle:"资料备份",exportBtn:"汇出 JSON",importBtn:"汇入 JSON",resetBtn:"重设全部进度",
resetConfirm:"确定重设全部进度和设定？这个动作不可以还原。",importOk:"汇入成功",importBad:"档案格式不对，未有改动任何资料。",
saved:"已储存",todayDone:"今日计划完成，好好休息一下。",welcomeBack:"继续你的弦途",
toolFretboard:"全指板",toolChords:"和弦探索",toolIdentify:"和弦辨识",toolCircle:"五度圈",toolProgression:"和弦进行",toolTuner:"调音器",toolMetronome:"节拍器",
planTune:"调音热身",planTuneD:"用调音器逐弦调准，再轻轻扫一次。",planLesson:"今日一课",planEar:"听力小练习",planEarD:"听 5 题音程，不用急。",planChange:"和弦转换",planChangeD:"两个和弦慢慢来回，准比快重要。"},
en:{skip:"Skip to content",appName:"StringPath HK",tagline:"Guitar, Ukulele & Bass learning",language:"Language",
todayEyebrow:"Today's practice",todayTitle:"Short and right beats long and rushed",todaySub:"Tune up first, then one small goal. One small step is real progress.",
startToday:"Start today's practice",diagnostic:"Level check",todayPlan:"Today's plan",quickTools:"Quick tools",proCorner:"Pro corner",
proCornerText:"Advanced mode shows modes, extended chords, progression analysis and every parameter. Take it slowly.",openProgression:"Open progressions",
courses:"Course path",coursesLede:"L0 to L5, six lessons each. One small step per lesson; jump to the level that fits you.",
tools:"Toolbox",toolsLede:"Everything runs on your device. No recordings or data are uploaded.",
practice:"Practice room",practiceLede:"Short, focused practice on one goal. Rest when tired — no lost stars, no rankings.",
me:"My path",privacyTitle:"Privacy & offline",
privacyText:"No ads, no tracking, no account. Progress, works and recordings you choose to save stay on this device and are never uploaded; tuning and transcription analysis run locally. First launch needs network; basic features then work offline.",
versionText:"v1.2.0 trademark not formally searched",
navToday:"Today",navCourses:"Courses",navTools:"Tools",navPractice:"Practice",navMe:"Me",
general:"Simple mode",advanced:"Advanced mode",stars:"Stars",doneLessons:"Lessons done",practiceMin:"Practice minutes",level:"Suggested level",
min:"min",open:"Open",completed:"Done",markDone:"Complete lesson",undoDone:"Undo completion",goal:"Goal",steps:"Steps",
practiceTask:"Practice",mistake:"Common mistake",doneStandard:"Done when",readAloud:"Read aloud",stopRead:"Stop reading",
diagTitle:"Level check (8 questions)",diagIntro:"Answer honestly — no right or wrong, no lost points. It only picks your starting point.",
diagResult:"Suggested starting point",diagAgain:"Retake",next:"Next",
root:"Root",scale:"Scale / mode",tuning:"Tuning",showNote:"Note names",showInterval:"Intervals",leftHand:"Left-handed",
chordType:"Chord type",notes:"Notes",formula:"Formula",voicings:"Playable shapes",strum:"Strum",arp:"Arpeggio",
identifyHint:"Pick mute, open or a fret for each string and the chord will be identified.",mute:"Mute",openString:"Open",fret:"fret",
possible:"Possible names",exactMatch:"exact match",missingFifth:"no fifth",bass:"bass",play:"Play",stop:"Stop",
key:"Key",keySig:"Key signature",relMinor:"Relative minor",diatonic:"Diatonic chords",style:"Style",transpose:"Transpose",
tuner:"Tuner",tunerHint:"Tap a reference tone and tune to it, or use the microphone. Mic audio is analysed locally, never uploaded.",
refTone:"Reference",micStart:"Start mic tuner",micStop:"Stop mic",micDenied:"Microphone unavailable: permission may be denied or unsupported. Use the reference tones instead.",
micUnsupported:"This browser does not support mic pitch detection. Please use reference tones.",listening:"Listening… play one string",inTune:"In tune",sharp:"Sharp",flat:"Flat",
metronome:"Metronome",bpm:"Tempo BPM",beats:"Beats per bar",subdiv:"Subdivision",tap:"Tap tempo",start:"Start",pause:"Pause",
earTitle:"Ear training",earInterval:"Intervals",earChord:"Chord quality",playQuestion:"Play question",correct:"Correct — well done!",tryAgain:"Not yet — no problem, listen again and choose slowly.",
fretTitle:"Fretboard trainer",fretFind:"Find the note",fretName:"Name the note",score:"Correct this round",
timerTitle:"Focus timer",timerHint:"Pick a duration and focus on one goal. Minutes are logged automatically.",finishEarly:"Finish early & log",
changeTitle:"Chord-change trainer",chordA:"Chord A",chordB:"Chord B",cycles:"Round trips done",recordSession:"Log this session",
progress:"My progress",settings:"Settings",fontSize:"Font size",fontStd:"Standard",fontLarge:"Large",fontXLarge:"Extra large",
highContrast:"High contrast",reduceMotion:"Reduce motion",mode:"Mode",soundTest:"Sound test",soundOk:"If you heard the arpeggio, sound works. Check the silent switch and volume too.",
installTitle:"Add to home screen",installText:"iPhone/iPad: open in Safari, tap Share, then “Add to Home Screen”. Android: Chrome menu → “Install app” or “Add to Home Screen”. Then it opens full-screen and basics work offline.",
installBtn:"Install WebApp",dataTitle:"Data backup",exportBtn:"Export JSON",importBtn:"Import JSON",resetBtn:"Reset all progress",
resetConfirm:"Reset all progress and settings? This cannot be undone.",importOk:"Import successful",importBad:"That file format is not right; nothing was changed.",
saved:"Saved",todayDone:"Today's plan is done — rest well.",welcomeBack:"Continue your path",
toolFretboard:"Fretboard",toolChords:"Chord explorer",toolIdentify:"Chord identifier",toolCircle:"Circle of fifths",toolProgression:"Progressions",toolTuner:"Tuner",toolMetronome:"Metronome",
planTune:"Tune & warm up",planTuneD:"Tune each string, then one gentle strum.",planLesson:"Today's lesson",planEar:"Ear mini-set",planEarD:"Five interval questions, no rush.",planChange:"Chord changes",planChangeD:"Two chords back and forth — accuracy first."}
};
const HANS_MAP={"結":"结","樂":"乐","練習":"练习","課":"课","調":"调","聲":"声","聽":"听","彈":"弹","撳":"按","唔":"不","嘅":"的","喺":"在","咗":"了","啲":"些","嚟":"来","俾":"给","揀":"选","識":"识","開":"开","關":"关","進":"进","階":"阶","級":"级","這":"这","個":"个","們":"们","與":"与","為":"为","後":"后","時":"时","間":"间","點":"点","線":"线","圖":"图","顯示":"显示","選擇":"选择","記住":"记住","開始":"开始","完成":"完成","錯誤":"错误","目標":"目标","步驟":"步骤","常見":"常见","應該":"应该","輕":"轻","慢":"慢","準":"准","確":"确","認":"认","識別":"识别","轉":"转","換":"换","節":"节","拍":"拍","細":"细","分":"分","測":"测","速":"速","暫":"暂","停":"停","錄":"录","匯":"汇","備":"备","份":"份","設":"设","定":"定","字體":"字体","標準":"标准","對":"对","比":"比","減":"减","動":"动","畫":"画","左手":"左手","模式":"模式","語言":"语言","繁體":"繁体","簡體":"简体","專業":"专业","舞台":"舞台","第一":"第一","行到":"走到","唔使":"不用","練得":"练得","就得":"就好","先":"先","跟住":"然后","一個":"一个","已經":"已经","進步":"进步","今日":"今日","計劃":"计划","常用":"常用","工具":"工具","角落":"角落","可以":"可以","睇齊":"看齐","延伸":"延伸","分析":"分析","全部":"全部","參數":"参数","慢慢":"慢慢","一次過":"一次","學晒":"学完","路線":"路线","每級":"每级","唔識":"不懂","緊要":"要紧","一課":"一课","一小步":"一小步","識嘅":"懂的","跳去":"跳到","啱自己":"适合自己","級別":"级别","全部喺":"全部在","你部":"你的","裝置":"装置","入面":"内","運作":"运作","唔上傳":"不上传","任何":"任何","錄音":"录音","資料":"资料","練習室":"练习室","短時間":"短时间","專心":"专心","攰":"累","休息":"休息","唔扣星":"不扣星","唔排名":"不排名","私隱":"隐私","離線":"离线","冇廣告":"没有广告","冇追蹤":"没有追踪","唔使開戶口":"不用开账户","進度":"进度","同設定":"和设定","只存":"只存","呢部":"这部","咪高峰":"麦克风","只喺本機":"只在本机","分析音高":"分析音高","唔會":"不会","上傳或錄低":"上传或录下","首次開啟":"首次开启","需要網絡":"需要网络","載入":"载入","之後":"之后","基本功能":"基本功能","可離線使用":"可离线使用","版本":"版本","私人原型":"私人原型","商標未查冊":"商标未查册","未公開":"未公开"};
function toHans(s){let o=s;for(const k of Object.keys(HANS_MAP).sort((a,b)=>b.length-a.length))o=o.split(k).join(HANS_MAP[k]);return o;}

/* v1.2.0 新增三語標籤 */
Object.assign(I18N["zh-Hant"],{versionText:"版本 v1.2.0 商標未正式查冊",
toolLoop:"伴奏 Loop",toolStudio:"創作台",
loopTitle:"伴奏 Loop",loopHint:"揀模板一掣播，跟住伴奏練。鼓、Bass、和弦都係即時合成，唔使上網。",
template:"進行模板",countIn:"倒數一小節入拍",muteBars:"靜音挑戰（播 2 小節、靜 2 小節）",
loops:"循環次數",loopForever:"不停循環",drums:"鼓",bassTrack:"Bass 軌",chordTrack:"和弦軌",volume:"音量",
nowChord:"而家",nextChord:"下一小節",suggestedScale:"建議音階",muteMine:"靜音我嘅軌自己彈",
barWord:"小節",countingIn:"倒數入拍…",silentBar:"靜音小節，自己數拍",
studioTitle:"創作台",studioHint:"寫你自己嘅和弦譜同 TAB，作品只存喺呢部裝置，唔上傳。",
advHint:"進階模式有齊分軌、移調、TAB 編輯同旋律靈感。",workTitle:"作品名",untitled:"未命名作品",
newWork:"新作品",deleteWork:"刪除作品",duplicateWork:"複製作品",myWorks:"我嘅作品",
addBar:"加小節",copyBar:"複製",moveLeft:"← 移",moveRight:"移 →",deleteBar:"刪除",
barBeats:"呢小節拍數",transposeDown:"移調 −1",transposeUp:"移調 +1",
exportWork:"匯出作品 JSON",importWork:"匯入作品",copyChart:"複製文字和弦譜",printChart:"列印和弦譜",
copied:"已複製",copyFail:"複製唔到，請用匯出。",
tabEditor:"TAB 編輯",tabHint:"撳格揀位置，再撳品位數字入音；撳「清除」刪音。由高音弦寫到低音弦。",
addSteps:"加一行（16 步）",clearCell:"清除",playTab:"播放 TAB",exportTab:"複製文字 TAB",
motifTitle:"旋律靈感",motifHint:"即時原創生成 4 小節動機，唔係任何歌曲。可以重骰、播放、存入作品。",
motifGen:"生成新動機",motifSave:"存入作品（備註＋TAB 草稿）",motifEmpty:"未有動機，撳生成試下。",
notes:"備註",notesPh:"寫低想法、歌詞草稿…",workSaved:"作品已自動儲存喺裝置",
deleteConfirm:"確定刪除呢首作品？唔可以還原。",importWorkOk:"作品匯入成功",
playWork:"播放作品",stopAll:"停止",generalLoopHint:"一般模式：一揀模板就播得。想分軌靜音自己彈，開進階模式。"});
Object.assign(I18N["zh-Hans"],{versionText:"版本 v1.2.0 商标未正式查册",
toolLoop:"伴奏 Loop",toolStudio:"创作台",
loopTitle:"伴奏 Loop",loopHint:"选模板一按就播，跟着伴奏练。鼓、Bass、和弦都是即时合成，不用上网。",
template:"进行模板",countIn:"倒数一小节入拍",muteBars:"静音挑战（播 2 小节、静 2 小节）",
loops:"循环次数",loopForever:"不停循环",drums:"鼓",bassTrack:"Bass 轨",chordTrack:"和弦轨",volume:"音量",
nowChord:"现在",nextChord:"下一小节",suggestedScale:"建议音阶",muteMine:"静音我的轨自己弹",
barWord:"小节",countingIn:"倒数入拍…",silentBar:"静音小节，自己数拍",
studioTitle:"创作台",studioHint:"写你自己的和弦谱和 TAB，作品只存在这部装置，不上传。",
advHint:"进阶模式有齐分轨、移调、TAB 编辑和旋律灵感。",workTitle:"作品名",untitled:"未命名作品",
newWork:"新作品",deleteWork:"删除作品",duplicateWork:"复制作品",myWorks:"我的作品",
addBar:"加小节",copyBar:"复制",moveLeft:"← 移",moveRight:"移 →",deleteBar:"删除",
barBeats:"这小节拍数",transposeDown:"移调 −1",transposeUp:"移调 +1",
exportWork:"汇出作品 JSON",importWork:"汇入作品",copyChart:"复制文字和弦谱",printChart:"列印和弦谱",
copied:"已复制",copyFail:"复制不到，请用汇出。",
tabEditor:"TAB 编辑",tabHint:"按格选位置，再按品位数字入音；按「清除」删音。由高音弦写到低音弦。",
addSteps:"加一行（16 步）",clearCell:"清除",playTab:"播放 TAB",exportTab:"复制文字 TAB",
motifTitle:"旋律灵感",motifHint:"即时原创生成 4 小节动机，不是任何歌曲。可以重骰、播放、存入作品。",
motifGen:"生成新动机",motifSave:"存入作品（备注＋TAB 草稿）",motifEmpty:"未有动机，按生成试下。",
notes:"备注",notesPh:"写下想法、歌词草稿…",workSaved:"作品已自动储存在装置",
deleteConfirm:"确定删除这首作品？不可以还原。",importWorkOk:"作品汇入成功",
playWork:"播放作品",stopAll:"停止",generalLoopHint:"一般模式：选模板就播得。想分轨静音自己弹，开进阶模式。"});
Object.assign(I18N.en,{versionText:"v1.2.0 trademark not formally searched",
toolLoop:"Backing loop",toolStudio:"Studio",
loopTitle:"Backing loop",loopHint:"Pick a template and play along. Drums, bass and chords are synthesised live — no network needed.",
template:"Progression template",countIn:"One-bar count-in",muteBars:"Silent challenge (2 bars on, 2 bars silent)",
loops:"Loops",loopForever:"Loop forever",drums:"Drums",bassTrack:"Bass track",chordTrack:"Chord track",volume:"Volume",
nowChord:"Now",nextChord:"Next bar",suggestedScale:"Suggested scale",muteMine:"Mute my track & play it myself",
barWord:"Bar",countingIn:"Counting in…",silentBar:"Silent bar — count it yourself",
studioTitle:"Studio",studioHint:"Write your own chord charts and TAB. Works stay on this device only.",
advHint:"Advanced mode adds track mixing, transposing, TAB editing and melody ideas.",workTitle:"Title",untitled:"Untitled work",
newWork:"New work",deleteWork:"Delete work",duplicateWork:"Duplicate",myWorks:"My works",
addBar:"Add bar",copyBar:"Copy",moveLeft:"← Move",moveRight:"Move →",deleteBar:"Delete",
barBeats:"Beats in this bar",transposeDown:"Transpose −1",transposeUp:"Transpose +1",
exportWork:"Export work JSON",importWork:"Import work",copyChart:"Copy text chart",printChart:"Print chart",
copied:"Copied",copyFail:"Copy failed — use export instead.",
tabEditor:"TAB editor",tabHint:"Tap a cell, then tap a fret number. Clear removes the note. High string on top.",
addSteps:"Add row (16 steps)",clearCell:"Clear",playTab:"Play TAB",exportTab:"Copy text TAB",
motifTitle:"Melody ideas",motifHint:"An original 4-bar motif generated on the spot — not any existing song. Re-roll, play, save into your work.",
motifGen:"Generate motif",motifSave:"Save into work (notes + TAB draft)",motifEmpty:"No motif yet — tap generate.",
notes:"Notes",notesPh:"Ideas, lyric drafts…",workSaved:"Work auto-saved on this device",
deleteConfirm:"Delete this work? This cannot be undone.",importWorkOk:"Work imported",
playWork:"Play work",stopAll:"Stop",generalLoopHint:"Simple mode: pick a template and play. Open advanced mode for track muting."});



/* v1.4.1 新增三語標籤 */
Object.assign(I18N["zh-Hant"],{versionText:"版本 v1.4.1 · 商標未正式查冊",
privacyText:"冇廣告、冇追蹤、唔使開戶口。進度、作品同你主動儲存嘅錄音只存喺呢部裝置，唔會上傳；調音同扒譜分析只喺本機進行。首次開啟需要網絡載入，之後基本功能可離線使用。",
recTitle:"錄音慢速扒譜",recHint:"錄低自己彈，或者匯入自己嘅音檔，慢速重聽、A-B 循環段落。錄音只存喺呢部裝置，唔上傳。",
recStart:"● 開始錄音",recStop:"■ 停止錄音",recImport:"匯入音檔",recDelete:"刪除呢段",
recRecording:"錄音中",recDenied:"咪高峰用唔到：可能未俾權限，或者瀏覽器唔支援。可以匯入音檔代替。",
recUnsupported:"呢個瀏覽器唔支援錄音，可以匯入音檔代替。",
recNoAudio:"未有錄音。撳開始錄音，或者匯入音檔。",
recPlay:"播放",recPause:"暫停",recBack:"−1 秒",recFwd:"+1 秒",recRate:"速度",
recPitchKeep:"慢速保音高",recPitchNoKeep:"呢個瀏覽器慢速可能變音高",
recSetA:"設 A 點",recSetB:"設 B 點",recClearAB:"清除 A-B",recABLoop:"A-B 循環",
recDecodeFail:"呢個音檔解碼唔到，試下 wav／mp3／m4a 格式。",
recGeneralHint:"一般模式：錄音、播放、慢速、A-B 循環。進階模式有單音扒譜、TAB 草稿同錄音儲存管理。",
recAnalyze:"分析單音旋律",recAnalyzing:"分析緊…",recNotesTitle:"扒到嘅音符",
recAnalyzeHint:"只適合單音旋律；複雜和弦同伴奏不可靠，信心低嘅音符會標示。唔係全自動準確扒譜，記得自己耳仔核對。",
recNoNotes:"分析唔到清楚單音。試下錄得近啲、靜啲，或者揀 A-B 段再分析。",
recSaveTab:"存入創作台（新作品 TAB 草稿）",recSavedTab:"已存入創作台新作品",
recExportMidi:"匯出扒譜 MIDI",exportMidi:"匯出 MIDI",recMidiSaved:"MIDI 已匯出",
recSaveLocal:"儲存錄音到裝置",recSavedList:"已儲存錄音（只喺呢部裝置）",
recSaveOk:"錄音已儲存喺裝置",recSaveFail:"儲存唔到：裝置空間可能唔夠，或者瀏覽器唔支援。",
recLoad:"載入",recRemove:"刪除",recEmptyList:"未有已儲存錄音。",
recMetro:"節拍器疊加",recConfidence:"信心",recStartSec:"開始",recDurSec:"長度",
recLowConf:"信心低",recTooLong:"段落太長，只分析頭 120 秒。"});
Object.assign(I18N["zh-Hans"],{versionText:"版本 v1.4.1 · 商标未正式查册",
privacyText:"没有广告、没有追踪、不用开账户。进度、作品和你主动储存的录音只存在这部装置，不会上传；调音和扒谱分析只在本机进行。首次开启需要网络载入，之后基本功能可离线使用。",
recTitle:"录音慢速扒谱",recHint:"录下自己弹，或者汇入自己的音档，慢速重听、A-B 循环段落。录音只存在这部装置，不上传。",
recStart:"● 开始录音",recStop:"■ 停止录音",recImport:"汇入音档",recDelete:"删除这段",
recRecording:"录音中",recDenied:"麦克风用不到：可能未给权限，或者浏览器不支持。可以汇入音档代替。",
recUnsupported:"这个浏览器不支持录音，可以汇入音档代替。",
recNoAudio:"未有录音。按开始录音，或者汇入音档。",
recPlay:"播放",recPause:"暂停",recBack:"−1 秒",recFwd:"+1 秒",recRate:"速度",
recPitchKeep:"慢速保音高",recPitchNoKeep:"这个浏览器慢速可能变音高",
recSetA:"设 A 点",recSetB:"设 B 点",recClearAB:"清除 A-B",recABLoop:"A-B 循环",
recDecodeFail:"这个音档解码不到，试下 wav／mp3／m4a 格式。",
recGeneralHint:"一般模式：录音、播放、慢速、A-B 循环。进阶模式有单音扒谱、TAB 草稿和录音储存管理。",
recAnalyze:"分析单音旋律",recAnalyzing:"分析中…",recNotesTitle:"扒到的音符",
recAnalyzeHint:"只适合单音旋律；复杂和弦和伴奏不可靠，信心低的音符会标示。不是全自动准确扒谱，记得自己耳朵核对。",
recNoNotes:"分析不到清楚单音。试下录得近些、静些，或者选 A-B 段再分析。",
recSaveTab:"存入创作台（新作品 TAB 草稿）",recSavedTab:"已存入创作台新作品",
recExportMidi:"汇出扒谱 MIDI",exportMidi:"汇出 MIDI",recMidiSaved:"MIDI 已汇出",
recSaveLocal:"储存录音到装置",recSavedList:"已储存录音（只在这部装置）",
recSaveOk:"录音已储存在装置",recSaveFail:"储存不到：装置空间可能不够，或者浏览器不支持。",
recLoad:"载入",recRemove:"删除",recEmptyList:"未有已储存录音。",
recMetro:"节拍器叠加",recConfidence:"信心",recStartSec:"开始",recDurSec:"长度",
recLowConf:"信心低",recTooLong:"段落太长，只分析头 120 秒。"});
Object.assign(I18N.en,{versionText:"v1.4.1 · trademark not formally searched",
privacyText:"No ads, no tracking, no account. Progress, works and recordings you choose to save stay on this device and are never uploaded; tuning and transcription analysis run locally. First open needs network; basic features then work offline.",
recTitle:"Record & slow-down transcription",recHint:"Record yourself or import your own audio file, then replay slowly with A-B looping. Recordings stay on this device only.",
recStart:"● Start recording",recStop:"■ Stop recording",recImport:"Import audio",recDelete:"Delete this clip",
recRecording:"Recording",recDenied:"Microphone unavailable: permission may be denied or unsupported. Import an audio file instead.",
recUnsupported:"This browser does not support recording. Import an audio file instead.",
recNoAudio:"No clip yet. Tap start recording, or import an audio file.",
recPlay:"Play",recPause:"Pause",recBack:"−1s",recFwd:"+1s",recRate:"Speed",
recPitchKeep:"Slow playback keeps pitch",recPitchNoKeep:"Slow playback may change pitch in this browser",
recSetA:"Set A",recSetB:"Set B",recClearAB:"Clear A-B",recABLoop:"A-B loop",
recDecodeFail:"Could not decode that file. Try wav / mp3 / m4a.",
recGeneralHint:"Simple mode: record, play, slow down, A-B loop. Advanced mode adds single-note transcription, TAB drafts and saved recordings.",
recAnalyze:"Analyse single-note melody",recAnalyzing:"Analysing…",recNotesTitle:"Transcribed notes",
recAnalyzeHint:"Single-note melodies only; complex chords and accompaniment are unreliable, and low-confidence notes are marked. This is not fully automatic accurate transcription — check by ear.",
recNoNotes:"No clear single notes found. Record closer and quieter, or select an A-B section and analyse again.",
recSaveTab:"Save to Studio (new work TAB draft)",recSavedTab:"Saved as a new Studio work",
recExportMidi:"Export transcription MIDI",exportMidi:"Export MIDI",recMidiSaved:"MIDI exported",
recSaveLocal:"Save recording on device",recSavedList:"Saved recordings (this device only)",
recSaveOk:"Recording saved on device",recSaveFail:"Could not save: device storage may be full or unsupported.",
recLoad:"Load",recRemove:"Delete",recEmptyList:"No saved recordings yet.",
recMetro:"Metronome overlay",recConfidence:"Confidence",recStartSec:"Start",recDurSec:"Length",
recLowConf:"low confidence",recTooLong:"Section too long — analysing first 120 seconds only."});


Object.assign(I18N["zh-Hant"],{todayGoal:"今日目標",planDone:"完成",groupSee:"睇清楚",groupHear:"聽準確",groupPlay:"彈得順",enStepsNote:"英文版提供目標同步驟摘要；詳細步驟暫以中文版為準。"});
Object.assign(I18N["zh-Hans"],{todayGoal:"今日目标",planDone:"完成",groupSee:"看清楚",groupHear:"听准确",groupPlay:"弹得顺",enStepsNote:"英文版提供目标和步骤摘要；详细步骤暂以中文版为准。"});
Object.assign(I18N.en,{todayGoal:"Today's goal",planDone:"Done",groupSee:"See it",groupHear:"Hear it",groupPlay:"Play it",enStepsNote:"English edition: goal and step summary below. Full detailed steps are currently in the Chinese edition."});

/* v1.5.0 AI 創作三語 */
Object.assign(I18N["zh-Hant"],{versionText:"版本 v1.5.0 · 商標未正式查冊",toolAi:"AI 創作",
aiTitle:"AI 創作助手",aiHint:"講低心情同主題，一掣生成和弦進行、旋律、Bass 線、歌詞靈感同練習建議。冇 Key 都用到本機原創生成器。",
aiMood:"心情／主題",aiMoodPh:"例如：雨後天晴、想念朋友、清晨跑步…",aiLevel:"程度",aiBars:"長度（小節）",
aiGen:"✦ 生成創作靈感",aiGenLocal:"本機生成",aiGenerating:"生成緊…",aiSourceAi:"AI 草擬",aiSourceLocal:"本機原創生成（唔係 AI）",
aiChords:"和弦進行",aiMelody:"旋律（音名 · 第幾拍）",aiBass:"Bass 線建議",aiLyrics:"歌詞靈感（原創短句）",aiTips:"練習建議",
aiDisclaimer:"AI／本機草擬都要自己耳仔核實；原創生成唔保證唔會同已有旋律相似，公開或商用前請自行查證。",
aiPlay:"播放伴奏＋旋律",aiToStudio:"套用到創作台",aiToLoop:"套用到伴奏 Loop",aiSaveWork:"儲存為作品",
aiSavedWork:"已儲存為作品",aiAppliedLoop:"已套用到伴奏 Loop",aiEmpty:"未有靈感，填心情再撳生成。",
aiKeyTitle:"AI 設定（BYOK，用你自己嘅 Key）",aiProvider:"供應商",aiCustom:"自訂 OpenAI-compatible",
aiEndpoint:"Endpoint（例如 https://api.example.com/v1）",aiModel:"模型",aiKey:"API Key（只存呢部裝置）",
aiKeySaved:"Key 已儲存喺裝置（遮罩顯示）",aiKeyNone:"未儲存 Key：會用本機生成器",
aiSaveKey:"儲存 Key",aiDeleteKey:"刪除 Key",aiKeyDeleted:"Key 已刪除",aiKeyOk:"Key 已儲存，只存裝置",
aiGuide:"點拎 Key：去供應商官網開戶口，先揀免費試用、唔綁卡嘅方案，喺 API Keys 頁建立 Key 再貼入上面。Agnes 試用價以平台為準，唔再免費就唔好用；費用由你自己戶口承擔。Key 唔會入匯出備份，亦唔好貼去聊天或公開地方。",
aiPrivacy:(host)=>"會將你填嘅心情／主題、樂器、程度、調、BPM、風格同小節數傳去 "+host+" 生成，費用由你嘅戶口承擔。唔會傳錄音、進度或作品。繼續？",
aiFail:"AI 連唔到（可能冇網絡、CORS 或 Key 問題），已改用本機原創生成。",
aiCorrected:"AI 回覆有部分唔合樂理規格，已自動修正／降級。",
lvlBeginner:"初階",lvlIntermediate:"中階",lvlAdvanced:"進階"});
Object.assign(I18N["zh-Hans"],{versionText:"版本 v1.5.0 · 商标未正式查册",toolAi:"AI 创作",
aiTitle:"AI 创作助手",aiHint:"说下心情和主题，一按生成和弦进行、旋律、Bass 线、歌词灵感和练习建议。没有 Key 也可用本机原创生成器。",
aiMood:"心情／主题",aiMoodPh:"例如：雨后天晴、想念朋友、清晨跑步…",aiLevel:"程度",aiBars:"长度（小节）",
aiGen:"✦ 生成创作灵感",aiGenLocal:"本机生成",aiGenerating:"生成中…",aiSourceAi:"AI 草拟",aiSourceLocal:"本机原创生成（不是 AI）",
aiChords:"和弦进行",aiMelody:"旋律（音名 · 第几拍）",aiBass:"Bass 线建议",aiLyrics:"歌词灵感（原创短句）",aiTips:"练习建议",
aiDisclaimer:"AI／本机草拟都要自己耳朵核实；原创生成不保证不会与已有旋律相似，公开或商用前请自行查证。",
aiPlay:"播放伴奏＋旋律",aiToStudio:"套用到创作台",aiToLoop:"套用到伴奏 Loop",aiSaveWork:"储存为作品",
aiSavedWork:"已储存为作品",aiAppliedLoop:"已套用到伴奏 Loop",aiEmpty:"未有灵感，填心情再按生成。",
aiKeyTitle:"AI 设定（BYOK，用你自己的 Key）",aiProvider:"供应商",aiCustom:"自订 OpenAI-compatible",
aiEndpoint:"Endpoint（例如 https://api.example.com/v1）",aiModel:"模型",aiKey:"API Key（只存这部装置）",
aiKeySaved:"Key 已储存在装置（遮罩显示）",aiKeyNone:"未储存 Key：会用本机生成器",
aiSaveKey:"储存 Key",aiDeleteKey:"删除 Key",aiKeyDeleted:"Key 已删除",aiKeyOk:"Key 已储存，只存装置",
aiGuide:"怎样拿 Key：去供应商官网开账户，先选免费试用、不绑卡的方案，在 API Keys 页建立 Key 再贴入上面。Agnes 试用价以平台为准，不再免费就不要用；费用由你自己账户承担。Key 不会进入汇出备份，也不要贴到聊天或公开地方。",
aiPrivacy:(host)=>"会将你填的心情／主题、乐器、程度、调、BPM、风格和小节数传去 "+host+" 生成，费用由你的账户承担。不会传录音、进度或作品。继续？",
aiFail:"AI 连不到（可能没有网络、CORS 或 Key 问题），已改用本机原创生成。",
aiCorrected:"AI 回覆有部分不合乐理规格，已自动修正／降级。",
lvlBeginner:"初阶",lvlIntermediate:"中阶",lvlAdvanced:"进阶"});
Object.assign(I18N.en,{versionText:"v1.5.0 · trademark not formally searched",toolAi:"AI create",
aiTitle:"AI creation assistant",aiHint:"Describe a mood or theme and generate a chord progression, melody, bass line, lyric ideas and practice tips. Works without a key via the on-device original generator.",
aiMood:"Mood / theme",aiMoodPh:"e.g. after the rain, missing a friend, morning run…",aiLevel:"Level",aiBars:"Length (bars)",
aiGen:"✦ Generate idea",aiGenLocal:"Generate on device",aiGenerating:"Generating…",aiSourceAi:"AI draft",aiSourceLocal:"On-device original generation (not AI)",
aiChords:"Chord progression",aiMelody:"Melody (note · beat)",aiBass:"Bass line idea",aiLyrics:"Lyric ideas (original lines)",aiTips:"Practice tips",
aiDisclaimer:"Check AI / on-device drafts by ear. Original generation cannot guarantee no similarity to existing melodies — verify before publishing or commercial use.",
aiPlay:"Play backing + melody",aiToStudio:"Apply to Studio",aiToLoop:"Apply to backing loop",aiSaveWork:"Save as work",
aiSavedWork:"Saved as a work",aiAppliedLoop:"Applied to backing loop",aiEmpty:"No idea yet — add a mood and generate.",
aiKeyTitle:"AI settings (BYOK — your own key)",aiProvider:"Provider",aiCustom:"Custom OpenAI-compatible",
aiEndpoint:"Endpoint (e.g. https://api.example.com/v1)",aiModel:"Model",aiKey:"API key (stored on this device only)",
aiKeySaved:"Key saved on device (masked)",aiKeyNone:"No key saved: on-device generator will be used",
aiSaveKey:"Save key",aiDeleteKey:"Delete key",aiKeyDeleted:"Key deleted",aiKeyOk:"Key saved on device only",
aiGuide:"Getting a key: sign up on the provider's official site, choose a free trial with no card first, create a key on its API Keys page and paste it above. Agnes trial pricing is per the platform — stop if it is no longer free; costs are on your account. The key is excluded from backups; never paste it in chat or public places.",
aiPrivacy:(host)=>"Your mood/theme, instrument, level, key, BPM, style and bar count will be sent to "+host+" for generation, billed to your account. No recordings, progress or works are sent. Continue?",
aiFail:"AI unreachable (network, CORS or key issue) — used the on-device original generator instead.",
aiCorrected:"Parts of the AI reply did not fit the music spec and were corrected / downgraded.",
lvlBeginner:"Beginner",lvlIntermediate:"Intermediate",lvlAdvanced:"Advanced"});
/* ===== 課程資料（原創；標題/目標三語，步驟以繁中為主、簡中自動轉字、英文目標摘要） ===== */
const LEVELS=[
 {id:"L0",zh:"L0 零基礎",hans:"L0 零基础",en:"L0 Absolute beginner"},
 {id:"L1",zh:"L1 初階",hans:"L1 初阶",en:"L1 Beginner"},
 {id:"L2",zh:"L2 中階",hans:"L2 中阶",en:"L2 Intermediate"},
 {id:"L3",zh:"L3 進階",hans:"L3 进阶",en:"L3 Advanced"},
 {id:"L4",zh:"L4 專業",hans:"L4 专业",en:"L4 Professional"},
 {id:"L5",zh:"L5 專家／教師",hans:"L5 专家／教师",en:"L5 Expert / Teacher"}
];
function L(level,zh,hans,en,goal,goalEn,steps,practice,mistake,done){return{level,zh,hans,en,goal,goalEn,steps,practice,mistake,done:done||"跟練習完成一次，慢而準，唔使完美。"};}
const GUITAR_LESSONS=[
L("L0","認識結他與正確姿勢","认识吉他与正确姿势","Meet the guitar & posture","識分琴頭、琴頸、琴身，坐得穩、肩膀放鬆。","Name the parts and sit with relaxed shoulders.",["琴身貼近身體，琴頸微微向上","左手拇指放琴頸背面中間，唔好揸死","右手手腕放鬆，撥弦位置喺音孔附近"],"坐好 2 分鐘，逐弦輕輕撥一次，聽清楚每條弦。","聳肩同彎腰會好快攰；痛就停低休息。"),
L("L0","調音：六條弦 EADGBE","调音：六条弦 EADGBE","Tuning: EADGBE","用調音器逐弦調準，識聽偏高偏低。","Tune all six strings with the tuner.",["由最粗嘅低音 E 弦開始","扭弦鈕細細步，邊扭邊撥","指針入綠區先去下一條"],"用工具箱調音器完成一次全調音。","一次扭太多好易過頭；永遠由偏低慢慢升上去。"),
L("L0","點睇和弦圖同 TAB","点看和弦图与 TAB","Reading chord diagrams & TAB","睇得明和弦圖嘅弦、品、手指，同 TAB 六條線。","Read chord diagrams and the six TAB lines.",["和弦圖直線係弦，橫線係品","TAB 最底線係最粗嘅低音 E 弦","數字係第幾品，0 係空弦"],"喺和弦探索揀 C 同 G，照圖撳一次。","TAB 上下調轉係最常見錯誤，記住底線最粗。"),
L("L0","第一個單音練習","第一个单音练习","Your first single notes","用指尖撳弦，逐粒音清脆唔悶。","Fret clean single notes with fingertips.",["指尖垂直撳喺品格鐵線後面","撳實先撥，唔好撳喺鐵線上面","逐弦 0、1、2、3 品慢慢行"],"跟節拍器 60 BPM，每拍一粒音，行晒六弦。","手指攤平會掂到隔籬弦，聲音會悶。"),
L("L0","節奏入門：數拍子","节奏入门：数拍子","Rhythm basics: counting beats","識數 1-2-3-4，右手跟拍郁。","Count 1-2-3-4 and move with the beat.",["開節拍器 70 BPM","口數 1-2-3-4，腳輕踏","右手每拍向下掃一次空弦"],"掃空弦 2 分鐘，唔好快過節拍器。","追拍子越掃越快；慢而穩先係啱。"),
L("L0","手指熱身與護手","手指热身与护手","Warm-up & hand care","熱身、伸展，識得幾時要休息。","Warm up, stretch, and know when to rest.",["彈之前輕輕轉手腕、伸展手指","每練 15 分鐘休息一下","指尖痛係正常，關節痛要停"],"做一次 3 分鐘熱身再開始今日練習。","忍痛死練會受傷；短時間多次好過一次過。"),
L("L1","開放和弦：Em、Am、E、A","开放和弦：Em、Am、E、A","Open chords: Em, Am, E, A","四個基本和弦逐弦都響。","Play Em, Am, E and A cleanly.",["Em 只用兩隻手指，最易開始","撳好之後逐弦撥，搵悶音","手指盡量企直，唔好掂隔籬弦"],"每個和弦掃 4 拍，輪流做 5 分鐘。","手指瞓低掂住空弦，嗰條弦就唔響。"),
L("L1","開放和弦：C、G、D、Dm","开放和弦：C、G、D、Dm","Open chords: C, G, D, Dm","再加四個常用和弦，湊齊八個。","Add C, G, D and Dm — eight chords in total.",["C 同 Am 手形好似，慢慢移一隻手指","G 用三隻手指，留意低音弦","D 只掃最幼四條弦"],"C→G→D→Dm 各 4 拍，慢慢來回。","D 掃埋粗弦會好嘈；右手控制範圍。"),
L("L1","和弦轉換：慢而準","和弦转换：慢而准","Chord changes: slow & accurate","兩個和弦之間唔停拍咁轉換。","Change between two chords without stopping.",["揀 Em 同 Am，節拍器 60 BPM","最後一拍已經準備移手指","轉唔切就再慢啲，唔好停"],"用練習室和弦轉換訓練做 3 分鐘。","停低等手指到位會打斷節奏；寧願慢。"),
L("L1","掃弦節奏型入門","扫弦节奏型入门","Strumming patterns","識下下上上、下上嘅基本掃法。","Play a basic down-down-up pattern.",["右手手腕放鬆，好似搖手咁","唔掃嗰拍手都照郁，唔掂弦","先用悶音練節奏，再加和弦"],"用 Em 練下、下上、上下上，2 分鐘。","手臂成隻郁會好攰；用手腕。"),
L("L1","小調五聲音階第一格","小调五声音阶第一格","Minor pentatonic, first box","記住第一格形狀，上下行都順。","Learn the first pentatonic box up and down.",["喺全指板揀 A 小調五聲睇形狀","由低音弦開始逐粒彈","上行完再下行，唔好跳音"],"跟 60 BPM 上下行 5 次。","只識形狀唔識根音喺邊，之後即興會迷路。"),
L("L1","第一首原創練習曲","第一首原创练习曲","Your first practice song","用四個和弦彈完一首簡單練習曲。","Play a full simple song with four chords.",["進行：C - G - Am - F（F 用簡化按法）","每和弦掃 4 拍","錄低自己彈一次，聽下邊度卡"],"彈三個循環唔停，慢都唔緊要。","彈錯停低重來；演出要識繼續行。"),
L("L2","封閉和弦：E 形同 A 形","封闭和弦：E 形与 A 形","Barre chords: E & A shapes","食指封閉，喺唔同品彈出唔同和弦。","Play movable E- and A-shape barres.",["食指用側面輕壓，唔好死㩒","拇指喺琴頸背面俾力","由第 5 品開始練，較易撳"],"F（1品）同 Bm（2品A形）各掃 4 拍輪流。","死力㩒會手痛；靠手臂輕輕拉後。"),
L("L2","CAGED 系統入門","CAGED 系统入门","CAGED system intro","五個形狀點樣連起成條頸。","See how five shapes connect the neck.",["C、A、G、E、D 五個開放形狀","每個形狀都可以移位封閉","搵出每個形狀入面根音位置"],"用 C 和弦喺五個位置各彈一次。","背形狀唔搵根音，移位就會亂。"),
L("L2","三和弦與轉位","三和弦与转位","Triads & inversions","三條弦組上面彈大、小三和弦。","Play major/minor triads on string sets.",["三和弦係 1-3-5 三粒音","轉位即係換邊粒音做低音","先練最幼三條弦"],"C 大調三和弦三個轉位上下行。","只彈大和弦形狀，唔知入面邊粒係三音。"),
L("L2","大調音階與順階和弦","大调音阶与顺阶和弦","Major scale & diatonic chords","一個調入面七個和弦點嚟。","Build the seven chords of a major key.",["大調音階全全半全全全半","每個音上面疊三度成和弦","I ii iii IV V vi vii°"],"用五度圈揀 G 調，彈晒七個順階和弦。","背和弦表唔明原理，轉調就唔識。"),
L("L2","指彈入門：拇指低音","指弹入门：拇指低音","Fingerstyle: thumb bass","拇指彈低音，手指彈高音弦。","Thumb on bass, fingers on treble strings.",["拇指負責最粗三條弦","食指、中指、無名指各管一條幼弦","先慢速逐粒彈，唔好勾弦"],"用 C 和弦彈低音-高音交替 3 分鐘。","手指勾起條弦會好嘈；輕輕撥。"),
L("L2","伴奏與主音點分工","伴奏与主音点分工","Rhythm vs lead roles","明伴奏穩節奏、主音講故事。","Understand rhythm and lead roles.",["伴奏：和弦、節奏、留空間","主音：旋律、句法、呼吸位","兩者都唔好彈到密麻麻"],"用進行 Loop，先掃和弦再彈五聲音階。","主音彈足全程冇停頓，聽眾會攰。"),
L("L3","調式音階：Dorian 與 Mixolydian","调式音阶：Dorian 与 Mixolydian","Modes: Dorian & Mixolydian","同一組音，唔同根音唔同味道。","Same notes, different home, different flavour.",["Dorian 係小調加升六音，較光","Mixolydian 係大調加降七音，較藍調","喺全指板對比兩者同大小調"],"用 A Dorian 喺 Am7 進行上面即興。","背晒七個調式名但唔聽味道，冇用。"),
L("L3","琶音：跟和弦彈音","琶音：跟和弦弹音","Arpeggios: play the chord tones","即興時瞄準和弦音，唔再亂彈音階。","Target chord tones when improvising.",["琶音即係逐粒彈和弦組成音","先練大、小、屬七琶音","轉和弦時落喺新和弦嘅三音"],"跟 ii-V-I 進行，每個和弦彈琶音。","成段即興只用音階，唔跟和弦走。"),
L("L3","延伸和弦：9、11、13","延伸和弦：9、11、13","Extended chords: 9, 11, 13","喺七和弦上面加顏色音。","Add colour tones above seventh chords.",["9 音係二音高八度","結他通常省略五音俾位延伸音","先試 add9 同 9 嘅分別"],"用和弦探索對比 C、Cadd9、C9 嘅聲音。","乜音都加晒，手指唔夠用又嘈。"),
L("L3","即興句法與呼吸","即兴句法与呼吸","Phrasing & breathing","彈句好似講嘢，有停頓有重點。","Phrase like speech, with pauses.",["一句 2-4 拍，跟住停一停","重複動機再變化","用推弦、滑音、顫音加感情"],"錄一段即興，數下自己停頓夠唔夠。","彈足 32 分音符冇呼吸，冇記憶點。"),
L("L3","轉調與 Capo 實戰","转调与 Capo 实战","Transposing & capo","同一首歌轉去啱唱嘅調。","Move a song to a singable key.",["Capo 夾高一品，音高升半音","手形唔變，實際調變咗","用進行工具轉調對照"],"將 C 調進行轉去 D、E、F 各彈一次。","夾 Capo 之後唔記得實際係咩調。"),
L("L3","不同調弦探索","不同调弦探索","Alternate tunings","Drop D、Open G、DADGAD 嘅味道。","Explore Drop D, Open G and DADGAD.",["Drop D：低音弦降去 D，Power chord 易彈","Open G：空弦掃就係 G 和弦","DADGAD：好啱指彈同民謠"],"揀一種調弦，用全指板搵根音位置。","調完唔記得調返標準，下一首歌全錯。"),
L("L4","Jazz 和聲入門：ii-V-I","Jazz 和声入门：ii-V-I","Jazz harmony: ii–V–I","爵士最核心嘅進行點運作。","How the core jazz progression works.",["ii 小七、V 屬七、I 大七","三音同七音係引導音","用琶音連起三個和弦"],"喺三個唔同調彈 ii-V-I 琶音。","只背形狀唔聽引導音點解決。"),
L("L4","調式互換與借用和弦","调式互换与借用和弦","Modal interchange","向平行小調借和弦加色彩。","Borrow chords from the parallel minor.",["C 大調可借 Cm 嘅 iv、bVI、bVII","借用和弦帶少少憂傷感","留意旋律音會唔會撞"],"喺 C 調進行入面試加 Fm 同 Bb。","亂借到旋律撞音都唔知。"),
L("L4","變屬和弦與替代","变属和弦与替代","Altered dominants & substitution","V 和弦加張力再解決。","Add tension to V, then resolve.",["b9、#9、#5 係常用變音","三全音替代：V 換做 bII7","張力越大，解決越滿足"],"用 G7b9 去 C，同普通 G7 對比聽。","加變音但唔解決，聽落只係錯音。"),
L("L4","聲部進行：少郁手指","声部进行：少郁手指","Voice leading","和弦轉換時每把聲行最短路。","Move each voice the shortest way.",["共同音保留唔郁","其他聲行半音或全音","低音行得順最重要"],"用三和弦轉位行 C-Am-F-G。","每個和弦跳去新位置，聲音斷晒。"),
L("L4","複雜節奏與切分","复杂节奏与切分","Complex rhythm & syncopation","喺反拍落重音，groove 即刻唔同。","Accent off-beats for groove.",["先數清 16 分音符格仔","切分即係重音唔喺正拍","用節拍器細分功能練"],"70 BPM 16 分細分，掃切分型 3 分鐘。","未數清格仔就亂掃，節奏會散。"),
L("L4","編曲：點樣唔好彈太多","编曲：点样唔好弹太多","Arranging: play less","留空間俾其他樂器同人聲。","Leave space for voice and band.",["揀音域：低、中、高唔好撞人聲","節奏型同鼓配合","唔彈都係編曲決定"],"同一進行彈三個版本：密、疏、只彈低音。","全程掃足六弦，乜都聽唔清。"),
L("L5","扒譜與聽力深化","扒谱与听力深化","Transcription by ear","聽得出進行、旋律同節奏型。","Hear progressions, melody and rhythm.",["先聽低音行去邊，定根音","再聽和弦品質大定小","旋律逐句慢聽重複"],"用聽力訓練做和弦品質 10 題。","一開始就想聽晒全部聲部，會亂。"),
L("L5","演出準備與台風","演出准备与台风","Performance preparation","上台前點練先唔慌。","Prepare so the stage feels calm.",["成首歌由頭彈到尾唔停，練錯都繼續","模擬企喺度彈","後備弦、調音器、Capo 清單"],"企起身完整彈一次練習曲並錄影。","只坐喺度練，上台企起身就唔慣。"),
L("L5","教學法：點教新手","教学法：点教新手","Teaching beginners","將複雜嘢拆到人人跟到。","Break complex ideas into small steps.",["一課一個目標","示範、跟做、即時回饋","唔好用術語嚇新手"],"用一分鐘教朋友彈 Em 和弦。","一次講晒所有理論，學生只會驚。"),
L("L5","作品集與原創寫作","作品集与原创写作","Portfolio & original writing","寫自己嘅進行同旋律，記錄低。","Write and record your own ideas.",["由一個進行開始寫旋律","錄低每版，唔好刪舊版","寫低調、速度、和弦"],"用進行工具作一個 4 小節循環並錄低。","只喺腦入面諗，唔錄低好快唔記得。"),
L("L5","專業練習系統","专业练习系统","A professional practice system","設計自己嘅長期練習計劃。","Design your own long-term routine.",["弱項優先，唔好只練識嘅","錄音覆盤，客觀聽","每週一個小目標"],"寫低下週三個練習目標同時間。","日日亂彈冇目標，進步好慢。"),
L("L5","跨風格整合","跨风格整合","Cross-style integration","民謠、藍調、爵士、流行點互通。","Connect folk, blues, jazz and pop.",["同一進行唔同風格彈法","聽多啲唔同風格嘅根源","揀自己嘅聲音"],"同一 ii-V-I 用三種風格各彈一次。","只識一種風格，音樂路會窄。")
];
const UKE_LESSONS=[
L("L0","持琴與調音 GCEA","持琴与调音 GCEA","Hold & tune GCEA","識抱琴，逐弦調準 G-C-E-A。","Hold the uke and tune G-C-E-A.",["琴身貼前臂，琴頸微微向上，唔好死揸琴頸","四弦由上而下 G C E A；標準 G 弦係高音弦，屬 re-entrant 調弦","用調音器逐弦細步調，入綠區先去下一弦"],"完成一次全調音，再由 G 弦輕掃到 A 弦三次。","以為 G 弦最低音；標準 GCEA 嘅 G 比 C 弦高。","四弦調準，輕掃時每弦都清楚。"),
L("L0","認識琴身、品格與手指編號","认识琴身、品格与手指编号","Parts, frets & finger numbers","識分琴頭、琴頸、琴身，知手指 1 至 4 號點分。","Name the parts, frets and fingers 1–4.",["琴頭有弦鈕，琴頸有品格，琴身有音孔","食指1、中指2、無名指3、尾指4","拇指放琴頸背面，唔好包住成條頸"],"指出四弦名同 1 至 12 品位置各一次。","拇指包頸會令其他手指唔夠長。","唔睇提示都講得出弦名同手指編號。"),
L("L0","第一個單音：指尖企直","第一个单音：指尖站直","First single notes","逐弦撳出清脆單音，唔悶唔 buzz。","Play clean single notes on every string.",["指尖垂直撳喺品格鐵線後面","撳實先撥，唔好撳正鐵線","逐弦彈 0、2、3、5 品，聽清每粒"],"跟 60 BPM 逐弦上下行一次。","手指攤平掂隔籬弦，空弦會唔響。","四弦各四粒音都清楚，節奏穩定。"),
L("L0","數拍子與右手節奏","数拍子与右手节奏","Counting & right-hand rhythm","識數 1-2-3-4，右手跟拍穩定掃。","Count 1-2-3-4 with a steady strum.",["開節拍器 70 BPM，口數四拍","食指指甲向下掃、指腹向上掃","唔掃嗰拍右手都照郁，保持格仔"],"悶住弦掃四拍型兩分鐘，唔好越掃越快。","成隻手臂郁會攰又唔準；用手腕。","連續八小節唔甩拍。"),
L("L0","第一組和弦 C 與 Am","第一组和弦 C 与 Am","First chords: C & Am","一隻手指彈到 C 同 Am，逐弦都響。","Play one-finger C and Am cleanly.",["C：無名指撳 A 弦 3 品","Am：中指撳 G 弦 2 品","撳好逐弦撥，搵出悶音再調整"],"C 同 Am 各掃四拍，來回五次。","手指瞓低掂住 E 或 A 弦。","兩個和弦四弦全響，轉換唔停拍。"),
L("L0","第一首原創練習循環","第一首原创练习循环","First practice loop","用 C-Am 完成穩定四小節循環。","Play a steady four-bar C–Am loop.",["每和弦掃四拍，右手唔好停","最後一拍準備移手指","彈錯都繼續去下一小節"],"循環三圈，慢速但唔中斷。","彈錯即停重來，節奏感建立唔到。","三圈完整完成，速度大致一致。"),
L("L1","基本和弦 C、Am、F、G7","基本和弦 C、Am、F、G7","Core chords C, Am, F, G7","四個常用和弦逐弦都響。","Play C, Am, F and G7 cleanly.",["F 用食指撳 E 弦1品、中指撳 G 弦2品","G7 逐弦檢查，唔好掂到空弦","每個和弦先分解撥，再掃"],"四和弦各掃四拍，輪流兩圈。","G7 手指擠埋掂隔籬弦。","四和弦分解同掃弦都清楚。"),
L("L1","和弦轉換：預備手指","和弦转换：预备手指","Chord changes: prepare early","兩個和弦之間唔停拍轉換。","Change chords without stopping the beat.",["揀 C 同 G7，節拍器 60 BPM","第三拍開始諗下一手形，第四拍移動","轉唔切就降速，右手照掃"],"用轉換訓練做三分鐘，記錄來回次數。","停低等左手，右手節奏會斷。","一分鐘內穩定來回，唔停拍。"),
L("L1","掃弦節奏型入門","扫弦节奏型入门","Strumming patterns","彈到下、下上、上下上嘅基本型。","Play down, down-up, up-down-up patterns.",["先悶音數清八分音符格仔","向下用指甲、向上用指腹","唔掃嗰格手都照郁"],"用 C 和弦跟 70 BPM 掃兩分鐘。","掃得太用力，Ukulele 音色會爆。","八小節節奏型穩定，音量平均。"),
L("L1","加多四個和弦 G、Dm、Em、A","加多四个和弦 G、Dm、Em、A","More chords: G, Dm, Em, A","擴充常用和弦庫，識睇圖自己撳。","Add G, Dm, Em and A from diagrams.",["喺和弦探索逐個睇按法","先分解確認組成音，再掃","留意 Em 同 A 嘅手指距離"],"八個已學和弦隨機抽四個各掃四拍。","只背圖唔聽悶音，掃出嚟先知錯。","四個新和弦逐弦清楚。"),
L("L1","和弦進行與轉換實戰","和弦进行与转换实战","Progressions in practice","C-G-Am-F 唔停拍循環。","Loop C–G–Am–F without stopping.",["用進行工具揀 C 調流行進行","每和弦一小節，先掃一拍再加節奏型","最後一拍預備下一和弦"],"循環四圈，錄低聽邊次轉換最卡。","只練和弦唔練進行，入歌就亂。","四圈完整，轉換位唔明顯停頓。"),
L("L1","自彈自唱與力度控制","自弹自唱与力度控制","Sing, play & dynamics","邊掃邊唱，識分主歌副歌力度。","Sing while strumming with dynamics.",["先哼旋律，唔好一開始就唱詞","主歌掃輕啲，副歌加多啲掃弦","唔夠氣就簡化右手型"],"用 C-Am-F-G7 循環哼唱兩分鐘。","右手同唱歌搶拍，兩樣都亂。","唱同掃可以同時維持四小節。"),
L("L2","封閉和弦與移位","封闭和弦与移位","Barre chords & moving shapes","食指封閉，同一手形移去唔同調。","Move barre shapes to new keys.",["食指用側面輕壓四弦，唔好死㩒","由第5品開始練，較易撳實","移一品即升半音，認住根音位置"],"用一個封閉形喺 3、5、7 品各掃四拍。","死力㩒會手痛又悶；靠手臂輕拉。","三個位置四弦都響。"),
L("L2","大調音階與指板地圖","大调音阶与指板地图","Major scale & fretboard map","喺全指板搵到 C 大調音，知根音喺邊。","Find C major notes and roots across the neck.",["大調公式全全半全全全半","喺全指板揀 C 大調睇根音","由低把位逐弦彈到高把位"],"C 大調上下行五次，跟 60 BPM。","只背格仔唔認根音，轉調就迷路。","上下行唔跳音，講得出根音位置。"),
L("L2","小調五聲音階即興入門","小调五声音阶即兴入门","Minor pentatonic improvisation","用五聲音階喺進行上彈短句。","Improvise short phrases with pentatonic.",["喺全指板揀 A 小調五聲","先只用三粒音作一句","句與句之間留停頓"],"跟 Am-F-C-G 進行即興八小節。","由頭彈到尾冇停頓，冇記憶點。","每句有起止，落音唔撞和弦。"),
L("L2","指彈入門：拇指與食指","指弹入门：拇指与食指","Fingerpicking: thumb & index","拇指食指交替，逐粒音平均。","Alternate thumb and index evenly.",["拇指負責 G、C 弦，食指負責 E、A 弦","利用 re-entrant G 弦做高音點綴","先慢速逐粒，唔好勾弦"],"用 Am 交替撥弦三分鐘。","勾弦太用力會走音同嘈。","連續兩分鐘音量同節奏平均。"),
L("L2","旋律彈奏：睇 TAB 逐句學","旋律弹奏：看 TAB 逐句学","Melody & TAB reading","睇 TAB 分清四弦，逐句彈旋律。","Read four-line TAB phrase by phrase.",["TAB 四線對應 A、E、C、G 弦由上至下","數字係品格，0 係空弦","一句一句練，唔好成首衝"],"用 C 大調音階寫四小節原創旋律彈出。","TAB 上下調轉係最常見錯誤。","四小節旋律唔停頓彈完。"),
L("L2","轉調：同一進行去唔同調","转调：同一进行去不同调","Transposing progressions","將 C 調進行轉去 D、F、G 調。","Transpose a progression to D, F and G.",["用進行工具轉調對照和弦名","搵每個新和弦最易按法","唔啱唱就轉調，唔好夾硬唱"],"同一進行三個調各彈一圈。","轉調後照用舊和弦名，會全錯。","三個調進行都正確彈到。"),
L("L3","延伸和弦 add9、maj7、9","延伸和弦 add9、maj7、9","Extended chords: add9, maj7, 9","聽得出延伸音帶嚟嘅顏色。","Hear the colour of extended chords.",["喺和弦探索對比 C、Cadd9、Cmaj7、C9","Ukulele 只有四弦，要揀最重要音","先分解聽，再放入進行"],"用 Cmaj7-Am7-Dm7-G7 循環兩圈。","乜延伸音都加，手指擠又撞旋律。","講得出四種和弦聽感分別。"),
L("L3","轉位與聲部進行","转位与声部进行","Inversions & voice leading","同一和弦換低音，轉換更順。","Use inversions for smoother changes.",["轉位即換邊粒和弦音做最低音","揀離上一和弦最近嘅按法","共同音盡量保留唔郁"],"用 C 三個轉位連去 F 同 G7。","每個和弦跳新位置，聲音斷晒。","轉換時手指移動明顯減少。"),
L("L3","調式：Dorian 與 Mixolydian","调式：Dorian 与 Mixolydian","Modes: Dorian & Mixolydian","同一組音唔同根音，味道唔同。","Same notes, different home and flavour.",["Dorian 係小調升六音，較光","Mixolydian 係大調降七音，較藍調","喺全指板對比根音位置"],"用 A Dorian 喺 Am7 進行即興八小節。","背名唔聽味道，學完唔識用。","即興落點圍繞正確根音。"),
L("L3","琶音跟和弦走","琶音跟和弦走","Arpeggios over changes","轉和弦時瞄準新和弦音。","Target chord tones over changes.",["琶音係逐粒彈和弦組成音","先練 maj7、m7、7 三種","轉和弦第一拍落根音或三音"],"跟 ii-V-I 每和弦彈琶音一小節。","成段只彈音階，唔跟和弦。","每個和弦第一粒都係和弦音。"),
L("L3","爵士伴奏 comping 入門","爵士伴奏 comping 入门","Jazz comping basics","用短掃同切分俾節奏空間。","Comp with short, syncopated strums.",["和弦掃短啲，掃完即放鬆左手停音","重音放反拍，唔好每拍掃足","用 maj7、m7、7 和弦"],"Dm7-G7-Cmaj7 每和弦切分掃兩小節。","掃足全程，爵士味道出唔到。","節奏有空位，進行清楚。"),
L("L3","即興句法與動機發展","即兴句法与动机发展","Phrasing & motifs","用短動機重複變化，唔亂彈。","Develop a short motif instead of noodling.",["先作三粒音動機","重複一次，再改尾音","留一小節呼吸"],"跟進行即興十六小節，至少重複動機三次。","彈足冇重複，聽眾記唔住。","動機清楚，有變化有停頓。"),
L("L4","Re-entrant 編排技巧","Re-entrant 编排技巧","Re-entrant arranging","利用高音 G 弦做旋律同伴奏交織。","Use high-G string for melody-accompaniment weave.",["G 弦唔係低音，編排時當高音聲部","拇指彈 G 弦可做旋律點","避免假設低音行進方向"],"用 C 和弦設計四小節指彈型，G 弦做旋律。","照結他低音邏輯編排，會亂晒聲部。","旋律線清楚，伴奏唔遮住。"),
L("L4","低音 G 與 D 調調弦","低音 G 与 D 调调弦","Low-G & D tuning","分清三種調弦用途同按法變化。","Compare high-G, low-G and D tuning.",["低音 G 令音域向下擴，適合指彈旋律","D 調 ADF#B 升全音，和弦手形對應轉調","換調弦前確認弦張力啱唔啱支琴"],"喺工具切換三種調弦，比較 C 和弦位置。","換調弦照用舊和弦名，實際音高已變。","講得出三種調弦分別同用途。"),
L("L4","進階指彈：旋律加低音","进阶指弹：旋律加低音","Advanced fingerstyle","同時保持旋律、和弦同節奏。","Keep melody, harmony and rhythm together.",["先彈旋律，再加每小節第一拍和弦音","拇指保持節奏，手指彈旋律","逐小節砌，唔好成首衝"],"編四小節原創指彈並錄低。","一加伴奏旋律就唔見。","錄音聽到旋律線完整。"),
L("L4","泛音、敲擊與音色控制","泛音、敲击与音色控制","Harmonics, percussion & tone","安全使用泛音同琴身敲擊加色彩。","Add harmonics and body percussion safely.",["12 品輕掂弦面撥，唔好撳實","敲擊用指尖輕敲琴面，唔好大力打","音色靠撥弦位置：近琴頸暖、近琴橋亮"],"每個技巧各試四次，音量唔好爆。","大力敲琴身會傷琴又嘈。","泛音響得出，敲擊輕而準。"),
L("L4","獨奏編曲：一支琴成首歌","独奏编曲：一支琴成首歌","Solo arranging","將旋律、和弦、節奏編入一支 Ukulele。","Arrange melody, chords and rhythm for solo uke.",["先定調同和弦進行","旋律放最高聲部，和弦音填空位","唔夠手指就省略五音"],"編八小節原創獨奏，寫低和弦。","乜都想彈晒，手指同聽感都擠。","八小節完整，旋律清楚。"),
L("L4","複雜節奏與切分掃弦","复杂节奏与切分扫弦","Complex rhythm & syncopation","十六分格仔入面放重音。","Place accents inside a 16th-note grid.",["先數清每拍四格","切分重音唔喺正拍","用節拍器細分慢練"],"70 BPM 切分掃弦三分鐘唔甩拍。","未數清格仔就亂掃，groove 散。","連續八小節切分穩定。"),
L("L5","扒譜與聽力深化","扒谱与听力深化","Transcription by ear","聽得出進行、旋律同掃弦型。","Hear progressions, melody and strumming.",["先聽低音同和弦品質","旋律逐句慢聽","掃弦型數格仔還原"],"用聽力訓練做和弦品質十題。","一開始聽晒全部聲部會亂。","十題至少答啱七題。"),
L("L5","演出準備與台風","演出准备与台风","Performance preparation","企喺度彈完整首，錯都繼續。","Perform standing, recover from mistakes.",["成首由頭到尾唔停練","模擬企喺度同望觀眾","後備弦、調音器清單"],"企起身錄一次完整演奏。","只坐喺度練，上台就唔慣。","完整演奏唔中斷。"),
L("L5","教學法：教新手第一課","教学法：教新手第一课","Teaching your first lesson","將持琴、調音、第一和弦拆細教。","Teach hold, tuning and first chord in small steps.",["一課一個目標","示範、跟做、即時回饋","唔用術語嚇新手"],"用五分鐘教朋友彈 C 同 Am。","一次講晒理論，學生只會驚。","學生彈到兩個和弦。"),
L("L5","作品集與原創寫作","作品集与原创写作","Portfolio & original writing","寫自己進行同旋律，記錄版本。","Write and record your own ideas.",["由四和弦循環開始","錄低每版唔刪舊版","寫低調、速度、調弦"],"作八小節原創並錄低。","唔錄低，好快唔記得諗法。","有錄音同和弦記錄。"),
L("L5","專業練習系統與路線整合","专业练习系统与路线整合","Professional practice system","設計長期計劃，整合封閉、五聲、指彈。","Design a long-term routine across skills.",["弱項優先，唔只練識嘅","每週一個小目標，錄音覆盤","完整路線：和弦、音階、指彈、編曲輪替"],"寫下週三個目標同練習時間。","日日亂彈冇目標，進步慢。","有書面計劃並完成一週記錄。"),
L("L5","跨風格整合","跨风格整合","Cross-style integration","民謠、爵士、流行、夏威夷風格互通。","Connect folk, jazz, pop and Hawaiian styles.",["同一進行用唔同掃法同和弦延伸","聽風格根源，唔抄旋律","揀自己聲音"],"同一進行三種風格各彈一圈。","只識一種掃法，音樂路窄。","三種版本聽得出分別。")
];
const BASS_LESSONS=[
L("L0","持琴與撥弦","持琴与拨弦","Hold & pluck","食指中指交替撥弦，音色平均。","Alternate index and middle fingers evenly.",["拇指放拾音器或 E 弦做支點","食指、中指輪流撥同一條弦","撥完手指停喺上一條弦"],"跟 70 BPM 空弦 E 逐拍撥兩分鐘。","只用一隻手指，快唔到又攰。","兩指音量接近，節奏穩定。"),
L("L0","認識四弦 EADG 與調音","认识四弦 EADG 与调音","Meet EADG & tuning","識四弦名，逐弦調準。","Name and tune E-A-D-G.",["由粗到幼 E A D G","用調音器逐弦細步調","低音手機咪較難測，參考音較可靠"],"完成一次全調音，逐弦撥俾自己聽。","扭弦鈕一次過太多，好易過頭。","四弦調準，講得出弦名。"),
L("L0","左手撳弦與指尖位置","左手按弦与指尖位置","Left-hand fretting","撳出清脆單音，唔 buzz。","Fret clean notes without buzz.",["指尖撳品格鐵線後面","拇指放琴頸背面中間","逐弦彈 0、2、3、5 品"],"跟 60 BPM 四弦上下行一次。","撳正鐵線或唔夠力會 buzz。","每粒音清楚，冇明顯雜音。"),
L("L0","節奏與靜音","节奏与静音","Rhythm & muting","識停音，groove 先企得穩。","Mute cleanly so the groove sits.",["左手輕放弦面即刻停音","右手掌邊可做悶音","休止符同音符一樣重要"],"彈一拍停一拍，練三分鐘。","唔識停音，低音糊埋一嚿。","停音乾淨，拍子唔甩。"),
L("L0","數拍子與跟鼓點","数拍子与跟鼓点","Counting & locking with drums","數清四拍，重點拍落啱位。","Count four beats and land accents.",["開節拍器 70 BPM 口數四拍","第一拍同第三拍彈根音","其餘拍休止，感受空間"],"用 E 根音練八小節。","彈足每一拍，唔知邊拍重要。","八小節第一拍準確落點。"),
L("L0","第一條簡單 bassline","第一条简单 bassline","Your first bassline","用根音彈完整四小節進行。","Play roots through a four-bar progression.",["進行 C-Am-F-G，每和弦一小節","每小節第一拍落根音","先慢速搵啱位置"],"循環三圈唔停。","搵音時停拍，樂隊會散。","三圈根音全啱、唔中斷。"),
L("L1","根音、五度、八度","根音、五度、八度","Root, fifth, octave","每個和弦最重要三粒音。","The three key chord tones.",["根音係和弦個名","五度同八度喺指板有固定相對位置","先喺一個把位練熟形狀"],"用進行工具彈根-五-八循環。","只彈根音悶，亂加音撞和弦。","三種音位置唔使諗都搵到。"),
L("L1","大調音階與指板地圖","大调音阶与指板地图","Major scale & fretboard map","喺指板搵 C 大調同根音。","Find C major and roots across the neck.",["大調全全半全全全半","喺全指板睇 C 大調根音","由低把位逐弦上下行"],"C 大調上下行五次。","背格仔唔認根音，轉調迷路。","上下行順，講得出根音位。"),
L("L1","小調與五聲音階","小调与五声音阶","Minor & pentatonic scales","用小調五聲作簡單填充句。","Use minor pentatonic for fills.",["喺全指板睇 A 小調五聲","先只用根音同五度","填充句放小節尾，唔搶主唱"],"跟 Am 進行每四小節加一句填充。","成段彈主音式填充，唔做低音本份。","填充唔遮人聲，落返根音。"),
L("L1","和弦進行跟彈","和弦进行跟弹","Following progressions","聽進行轉換，第一拍落新根音。","Land new roots on beat one.",["用進行工具揀流行進行","預先諗下一根音位置","轉和弦前一拍用五度接近"],"四個進行各循環兩圈。","等和弦轉咗先搵音，永遠慢一拍。","每次轉換第一拍準確。"),
L("L1","Groove 入門：少即是多","Groove 入门：少即是多","Groove basics: less is more","用休止同重複建立 groove。","Build groove with space and repetition.",["同一短型重複四小節","休止位唔好亂填","同節拍器第一拍對齊"],"作兩小節 groove 重複八次錄低。","每小節都唔同，聽眾捉唔到律動。","重複穩定，錄音聽到律動。"),
L("L1","樂隊角色與音量控制","乐队角色与音量控制","Band role & volume","明 Bass 係節奏和聲橋樑。","Understand bass as rhythm-harmony bridge.",["同底鼓對齊重點拍","唔好彈太多，留空間俾人聲","音量以聽清根音為準，唔好蓋鼓"],"跟進行彈簡單型並錄低覆盤。","彈到似主音結他，成隊亂。","錄音中根音清楚、唔搶戲。"),
L("L2","大調小調琶音","大调小调琶音","Major & minor arpeggios","逐粒彈和弦音，行遍把位。","Play chord tones across positions.",["大三 1-3-5，小三 1-b3-5","先一個把位，再移位","上行下行都練"],"C 大調同 A 小調琶音各五次。","背形狀唔知三音，轉調亂。","兩種琶音上下行順暢。"),
L("L2","七和弦琶音 maj7、m7、7","七和弦琶音 maj7、m7、7","Seventh-chord arpeggios","分清三種七和弦聲音同形狀。","Distinguish maj7, m7 and dominant 7.",["maj7 七音高，m7 七音低","屬七三音高、七音低，張力大","喺和弦頁睇和弦音位置"],"Cmaj7、Am7、G7 琶音各上下行。","三種七和弦撈亂，落音撞和弦。","講得出三者分別並彈啱。"),
L("L2","Walking Bass 入門","Walking Bass 入门","Walking bass intro","每拍一音，行去下個和弦。","One note per beat toward next chord.",["第一拍落根音","中間用和弦音同經過音","最後一拍半音接近下個根音"],"ii-V-I 慢速行四小節。","亂行唔落根音，樂隊迷路。","每小節第一拍係根音。"),
L("L2","切分與十六分節奏","切分与十六分节奏","Syncopation & 16ths","喺反拍落音，groove 更生動。","Place notes on off-beats.",["先數清每拍四格","重音放反拍，休止要乾淨","用節拍器細分慢練"],"70 BPM 切分型三分鐘。","未數清格仔亂彈，節奏散。","八小節切分穩定。"),
L("L2","移位與把位連接","移位与把位连接","Shifting & connecting positions","唔望都移得到把位，音唔斷。","Shift positions smoothly.",["移位時拇指輕放，唔好揸死","用滑音或空弦掩護移位","先練五品去七品"],"同一音階兩個把位上下行。","移位停頓，節奏斷。","移位無明顯停頓。"),
L("L2","填充句 fill 設計","填充句 fill 设计","Designing fills","小節尾加短句，帶返去根音。","Add short fills that return to root.",["fill 放第四小節尾","用琶音或五聲音階三至五粒音","最後落下一小節根音"],"四小節進行加一次 fill，循環四次。","fill 太長搶主唱又返唔到根音。","fill 後準確落根音。"),
L("L3","調式與和弦音選擇","调式与和弦音选择","Modes & chord-tone choices","用 Dorian、Mixolydian 揀音。","Choose notes with Dorian and Mixolydian.",["Dorian 適合 m7 和弦","Mixolydian 適合屬七和弦","先瞄準三音七音，再加經過音"],"Am7 用 Dorian、G7 用 Mixolydian 各彈八小節。","背調式名唔對應和弦，落音撞。","落點以和弦音為主。"),
L("L3","Funk groove 與 ghost note","Funk groove 与 ghost note","Funk groove & ghost notes","用悶音擊弦做節奏層。","Use muted ghost notes for rhythm.",["左手輕掂弦，右手撥出悶擊聲","ghost note 音量細過實音","先慢速數格仔"],"作一小節 funk 型重複八次。","ghost note 太大聲變亂音。","實音悶音層次清楚。"),
L("L3","Slap 入門與安全姿勢","Slap 入门与安全姿势","Slap basics, safely","拇指擊弦、手指勾弦，唔傷手。","Thumb slap and finger pop without strain.",["拇指用側面輕擊粗弦，唔好死打","食指輕勾幼弦，唔好拉太高","痛即停，短時間練習"],"E 弦 slap、G 弦 pop 交替慢練兩分鐘。","大力打弦傷手又傷琴。","聲音清脆，手腕放鬆。"),
L("L3","即興 bassline 創作","即兴 bassline 创作","Improvising basslines","跟進行即時作線，唔離根音。","Create lines over changes in real time.",["先定節奏型，再揀音","每小節第一拍根音","用五度八度同經過音連接"],"隨機進行即興十六小節錄低。","即興變主音獨奏，唔顧和弦。","進行清楚，線條有重複動機。"),
L("L3","讀譜與 TAB 深化","读谱与 TAB 深化","Reading notation & TAB","分清五線譜低音譜號同 TAB。","Read bass clef and TAB.",["低音譜號線間音逐個認","TAB 四線對應 G、D、A、E 由上至下","節奏先數，音高後彈"],"用 C 大調音階對照譜同 TAB 彈一次。","TAB 上下調轉，弦全錯。","講得出每線對應邊弦。"),
L("L3","五弦 Bass BEADG","五弦 Bass BEADG","Five-string BEADG","用低 B 弦擴音域，唔撈亂弦。","Use low B without losing orientation.",["五弦由粗到幼 B E A D G","低 B 適合落低根音，唔好濫用","其餘四弦位置同四弦琴一樣"],"喺工具切換五弦，搵 C、D、E 根音。","以為最粗弦仍係 E，全部彈錯。","五弦根音位置準確。"),
L("L4","進階 Walking 與半音接近","进阶 Walking 与半音接近","Advanced walking & approaches","用半音、五度接近目標和弦。","Approach targets by semitone and fifth.",["目標根音前一拍用上下半音","中間聲部行得順","唔好每小節同一路線"],"ii-V-I 三個調各行四小節。","接近音亂用，聽落似錯音。","目標根音準時到達。"),
L("L4","爵士和聲與替代進行","爵士和声与替代进行","Jazz harmony & substitution","明 ii-V-I、三全音替代對低音影響。","Understand ii–V–I and tritone subs.",["屬七可換三全音替代，根音變","低音要跟新根音走","先聽再彈，唔好背公式"],"G7 換 Db7 去 C，比較 bassline。","替代後照彈舊根音，撞和弦。","替代進行根音正確。"),
L("L4","編曲：低音點樣唔撞鼓同結他","编曲：低音点样唔撞鼓同吉他","Arranging around drums & guitar","揀音域同節奏位留空間。","Choose register and rhythm to leave space.",["同底鼓對齊重點，唔好每下都跟","結他密彈時 Bass 簡單","主歌副歌力度分層"],"同一進行編主歌副歌兩版 bassline。","乜都彈晒，混音糊埋。","兩版層次清楚。"),
L("L4","錄音入門：DI、音量與噪音","录音入门：DI、音量与噪音","Recording: DI, level & noise","錄到乾淨低音，唔爆音。","Record clean bass without clipping.",["DI 直入或咪收音先試音量","峰值留 headroom，唔好爆紅","檢查弦噪音同靜音"],"錄四小節 groove 覆盤聽噪音。","音量推爆，錄音失真救唔返。","錄音無爆音、根音清楚。"),
L("L4","無品 Bass 概念與音準","无品 Bass 概念与音准","Fretless concepts & intonation","明無品要靠耳同手指位置。","Understand fretless intonation by ear.",["手指位置即音高，差少少都走音","用空弦同泛音做參照","滑音係特色但唔好濫用"],"喺有品琴模擬唔望品格彈音階對照調音器。","以為無品只係冇鐵線，音準唔理。","講得出音準參照方法。"),
L("L4","複雜節奏與拍號變化","复杂节奏与拍号变化","Complex rhythm & odd meters","喺 3/4、6/8、5/4 保持 groove。","Groove in 3/4, 6/8 and 5/4.",["先數清每小節拍數","重音分組要一致","用節拍器換拍號慢練"],"三種拍號各彈八小節根音型。","照 4/4 彈法套落去，落點全錯。","每種拍號第一拍準確。"),
L("L5","扒譜：聽低音線","扒谱：听低音线","Transcribing basslines","聽得出根音行進同節奏型。","Hear root movement and rhythm.",["先聽每小節第一粒音","再聽節奏格仔","最後補填充音"],"用聽力訓練做音程十題。","一開始抄晒裝飾音，捉唔到根音。","十題至少答啱七題。"),
L("L5","演出準備與器材清單","演出准备与器材清单","Performance & gear checklist","上台前檢查琴、線、調音、後備。","Check bass, cable, tuning and spares.",["成首企喺度彈唔停","後備弦、線、電池清單","音量同監聽先試"],"企起身錄一次完整 bassline。","只坐練，上台唔慣又忘記器材。","完整演奏唔中斷，清單齊。"),
L("L5","教學法：教新手 groove","教学法：教新手 groove","Teaching groove to beginners","拆細節奏、靜音、根音三步教。","Teach rhythm, muting and roots in steps.",["一課一個目標","先拍手數拍，再上琴","即時回饋，唔嚇新手"],"五分鐘教朋友彈根音 groove。","一次講晒樂理，學生驚。","學生跟拍彈到根音。"),
L("L5","作品集與原創 bassline","作品集与原创 bassline","Portfolio & original lines","寫自己 bassline 並記錄。","Write and record original basslines.",["由進行同節奏型開始","錄低每版，寫低調同速度","保留簡單版同進階版"],"作八小節原創 bassline 錄低。","唔錄低，好快唔記得。","有錄音同進行記錄。"),
L("L5","專業練習系統","专业练习系统","Professional practice system","設計長期計劃，弱項優先。","Design a long-term, weakness-first routine.",["節奏、指板、聽力、曲目輪替","錄音覆盤客觀聽","每週一個小目標"],"寫下週三個目標同時間。","只練識嘅，弱項永遠弱。","有計劃並完成一週記錄。"),
L("L5","跨風格整合","跨风格整合","Cross-style integration","Funk、爵士、流行、搖滾低音互通。","Connect funk, jazz, pop and rock bass.",["同一進行唔同節奏同音選擇","聽風格根源，唔抄線","揀自己聲音"],"同一進行四種風格各彈一圈。","只識一種彈法，入唔到唔同樂隊。","四種版本聽得出分別。")
];
const LESSONS={guitar:GUITAR_LESSONS,ukulele:UKE_LESSONS,bass:BASS_LESSONS};
/* v1.1.0 Ukulele/Bass 各6課精要 index -> v1.1.0 完整課程 index（舊進度遷移，唔洗星） */
const LEGACY_LESSON_MAP={ukulele:{0:0,1:6,2:8,3:10,4:21,5:34},bass:{0:0,1:3,2:6,3:12,4:14,5:11}};
function migrateLegacyProgress(progress){
  if(!progress)return progress;
  for(const instId of Object.keys(LEGACY_LESSON_MAP)){
    const p=progress[instId];if(!p||!Array.isArray(p.completed))continue;
    p.completed=[...new Set(p.completed.map(i=>LEGACY_LESSON_MAP[instId][i]??i).filter(i=>Number.isInteger(i)&&i>=0&&i<LESSONS[instId].length))].sort((a,b)=>a-b);
    p.stars=Math.max(p.stars||0,p.completed.length);
  }
  return progress;
}
if(typeof module!=="undefined"&&module.exports){Object.assign(module.exports,{LEVELS,LESSONS,LEGACY_LESSON_MAP,migrateLegacyProgress});}

/* ===== v1.2.0 伴奏 Loop＋創作台：純邏輯（可 Node 測試，唔掂 DOM/音訊） ===== */
/* 進行模板：通用原創進行，羅馬數字 + 相對主音偏移；minor:true 表示以小調主音為準 */
const LOOP_TEMPLATES={
  pop:{zh:"流行 I–V–vi–IV",hans:"流行 I–V–vi–IV",en:"Pop I–V–vi–IV",seq:[["I",0,"maj"],["V",7,"maj"],["vi",9,"min"],["IV",5,"maj"]]},
  folk:{zh:"民謠 I–IV–V–I",hans:"民谣 I–IV–V–I",en:"Folk I–IV–V–I",seq:[["I",0,"maj"],["IV",5,"maj"],["V",7,"maj"],["I",0,"maj"]]},
  fifties:{zh:"懷舊 I–vi–IV–V",hans:"怀旧 I–vi–IV–V",en:"50s I–vi–IV–V",seq:[["I",0,"maj"],["vi",9,"min"],["IV",5,"maj"],["V",7,"maj"]]},
  jazz251:{zh:"爵士 ii–V–I",hans:"爵士 ii–V–I",en:"Jazz ii–V–I",seq:[["ii",2,"min7"],["V",7,"7"],["Imaj7",0,"maj7"],["vi",9,"min7"]]},
  blues12:{zh:"12 小節藍調",hans:"12 小节蓝调",en:"12-bar blues",blues:true,
    seq:[["I7",0,"7"],["I7",0,"7"],["I7",0,"7"],["I7",0,"7"],["IV7",5,"7"],["IV7",5,"7"],["I7",0,"7"],["I7",0,"7"],["V7",7,"7"],["IV7",5,"7"],["I7",0,"7"],["V7",7,"7"]]},
  andalusian:{zh:"Andalusian i–VII–VI–V",hans:"Andalusian i–VII–VI–V",en:"Andalusian i–VII–VI–V",minor:true,
    seq:[["i",0,"min"],["VII",10,"maj"],["VI",8,"maj"],["V",7,"maj"]]},
  minorPop:{zh:"小調流行 i–VI–III–VII",hans:"小调流行 i–VI–III–VII",en:"Minor pop i–VI–III–VII",minor:true,
    seq:[["i",0,"min"],["VI",8,"maj"],["III",3,"maj"],["VII",10,"maj"]]}
};
function loopChords(keyPc,templateId){
  const tpl=LOOP_TEMPLATES[templateId]||LOOP_TEMPLATES.pop;
  const flat=FLAT_KEYS.has(keyPc);
  return tpl.seq.map(([roman,off,type])=>({roman,root:pc(keyPc+off),type,beats:4,
    name:chordName(pc(keyPc+off),type,flat)}));
}
function suggestedScale(keyPc,templateId){
  const tpl=LOOP_TEMPLATES[templateId]||LOOP_TEMPLATES.pop;
  if(tpl.blues)return{root:keyPc,scale:"blues"};
  if(tpl.minor)return{root:keyPc,scale:"naturalMinor"};
  if(templateId==="jazz251")return{root:keyPc,scale:"major"};
  return{root:keyPc,scale:"majorPent"};
}
/* 風格節奏型（原創）：16 分步進，3/4 時只用頭 12 步 */
const LOOP_STYLES={
  folk:{zh:"民謠掃弦",hans:"民谣扫弦",en:"Folk strum",swing:0,
    kick:[0,8],snare:[4,12],hat:[0,2,4,6,8,10,12,14],chord:[0,4,8,12],chordMode:"strum",bass:[0,8],bassMode:"rootFifth"},
  pop:{zh:"流行",hans:"流行",en:"Pop",swing:0,
    kick:[0,8,10],snare:[4,12],hat:[0,2,4,6,8,10,12,14],chord:[0,2,4,6,8,10,12,14],chordMode:"arp",bass:[0,2,4,6,8,10,12,14],bassMode:"eighths"},
  rock:{zh:"搖滾",hans:"摇滚",en:"Rock",swing:0,
    kick:[0,8],snare:[4,12],hat:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],chord:[0,4,8,12],chordMode:"power",bass:[0,2,4,6,8,10,12,14],bassMode:"eighths"},
  jazz:{zh:"爵士 Swing",hans:"爵士 Swing",en:"Jazz swing",swing:0.55,
    kick:[0,8],snare:[7,15],hat:[0,4,6,8,12,14],chord:[4,11],chordMode:"comp",bass:[0,4,8,12],bassMode:"walking"},
  funk:{zh:"放克 Groove",hans:"放克 Groove",en:"Funk groove",swing:0,
    kick:[0,7,10],snare:[4,12,15],hat:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15],chord:[2,7,14],chordMode:"stab",bass:[0,3,6,10,12],bassMode:"funk"}
};
/* 創作台作品：驗證/正規化（匯入唔啱就回 null，唔好整爛現有資料） */
let workSeq=0;
function defaultWork(instrument){
  const instId=INSTRUMENTS[instrument]?instrument:"guitar";
  const strings=TUNINGS[INSTRUMENTS[instId].defaultTuning].midi.length;
  return{id:"w"+Date.now().toString(36)+(workSeq++),title:"",instrument:instId,key:0,bpm:90,
    style:"folk",beats:4,
    bars:[{root:0,type:"maj",beats:4},{root:7,type:"maj",beats:4},{root:9,type:"min",beats:4},{root:5,type:"maj",beats:4}],
    tab:{steps:16,cells:Array.from({length:strings},()=>Array(16).fill(null))},
    notes:"",motif:[],createdAt:Date.now(),updatedAt:Date.now()};
}
function validateWork(w){
  if(!w||typeof w!=="object")return null;
  if(!INSTRUMENTS[w.instrument])return null;
  if(!Array.isArray(w.bars)||!w.bars.length||w.bars.length>64)return null;
  const bars=[];
  for(const b of w.bars){
    if(!b||!Number.isInteger(b.root)||b.root<0||b.root>11)return null;
    if(!CHORD_TYPES[b.type])return null;
    const beats=Number.isInteger(b.beats)?Math.max(1,Math.min(8,b.beats)):4;
    bars.push({root:b.root,type:b.type,beats});
  }
  const strings=TUNINGS[INSTRUMENTS[w.instrument].defaultTuning].midi.length;
  let tab={steps:16,cells:Array.from({length:strings},()=>Array(16).fill(null))};
  if(w.tab&&Array.isArray(w.tab.cells)){
    const steps=Math.max(16,Math.min(128,Math.floor(w.tab.steps/16)*16||16));
    if(w.tab.cells.length!==strings)return null;
    const cells=[];
    for(const row of w.tab.cells){
      if(!Array.isArray(row))return null;
      const r=[];
      for(let i=0;i<steps;i++){
        const v=row[i];
        if(v===null||v===undefined)r.push(null);
        else if(Number.isInteger(v)&&v>=0&&v<=24)r.push(v);
        else return null;
      }
      cells.push(r);
    }
    tab={steps,cells};
  }
  const motif=Array.isArray(w.motif)?w.motif.filter(m=>m&&Number.isInteger(m.midi)&&m.midi>=0&&m.midi<=127)
    .map(m=>({midi:m.midi,bar:Math.max(0,Math.min(15,m.bar|0)),step:Math.max(0,Math.min(7,m.step|0))})).slice(0,64):[];
  return{id:typeof w.id==="string"&&w.id?w.id:"w"+Date.now().toString(36)+(workSeq++),
    title:typeof w.title==="string"?w.title.slice(0,80):"",
    instrument:w.instrument,
    key:Number.isInteger(w.key)?pc(w.key):0,
    bpm:Math.max(40,Math.min(208,Math.round(+w.bpm)||90)),
    style:LOOP_STYLES[w.style]?w.style:"folk",
    beats:w.beats===3?3:4,
    bars,tab,motif,
    notes:typeof w.notes==="string"?w.notes.slice(0,2000):"",
    createdAt:+w.createdAt||Date.now(),updatedAt:+w.updatedAt||Date.now()};
}
function parseWorksImport(data){
  /* 接受單首作品、{works:[...]} 或完整備份（含 works） */
  const list=Array.isArray(data)?data:(data&&Array.isArray(data.works)?data.works:[data]);
  const out=[];
  for(const w of list){const v=validateWork(w);if(v)out.push(v);}
  return out.length?out:null;
}
function transposeBars(bars,semitones){
  return bars.map(b=>({root:pc(b.root+semitones),type:b.type,beats:b.beats}));
}
function barChordName(bar,keyPc){return chordName(bar.root,bar.type,FLAT_KEYS.has(keyPc));}
function chordChartText(work){
  const flat=FLAT_KEYS.has(work.key);
  const lines=[(work.title||"Untitled")+"  ("+noteName(work.key,flat)+" · "+work.bpm+" BPM · "+work.beats+"/4)"];
  for(let i=0;i<work.bars.length;i+=4){
    lines.push("| "+work.bars.slice(i,i+4).map(b=>chordName(b.root,b.type,flat)+(b.beats!==work.beats?"("+b.beats+")":"")).join(" | ")+" |");
  }
  if(work.notes)lines.push("",work.notes);
  return lines.join("\n");
}
function tabMidi(tuningMidi,stringIdx,fret){
  if(fret===null||fret===undefined||stringIdx<0||stringIdx>=tuningMidi.length)return null;
  return tuningMidi[stringIdx]+fret;
}
function tabToText(work){
  const tuning=TUNINGS[INSTRUMENTS[work.instrument].defaultTuning].midi;
  const {steps,cells}=work.tab;
  const lines=[(work.title||"Untitled")+" TAB ("+INSTRUMENTS[work.instrument].en+")"];
  for(let start=0;start<steps;start+=16){
    /* TAB 由高音弦寫到低音弦 */
    for(let s=tuning.length-1;s>=0;s--){
      let row=noteName(tuning[s]).padEnd(2," ")+"|";
      for(let i=start;i<Math.min(start+16,steps);i++){
        const v=cells[s][i];
        row+=(v===null?"---":String(v).padStart(2,"-")+"-");
      }
      lines.push(row+"|");
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}
/* 旋律靈感：原創隨機動機，4 小節 × 8 個八分音符，rng 可注入做確定性測試 */
function generateMotif(keyPc,scaleKey,rng){
  rng=rng||Math.random;
  const steps=SCALES[scaleKey]?SCALES[scaleKey].steps:SCALES.majorPent.steps;
  const base=60+keyPc-(keyPc>6?12:0);
  const motif=[];let deg=Math.floor(rng()*steps.length);
  for(let bar=0;bar<4;bar++)for(let step=0;step<8;step++){
    if(step>0&&rng()<0.18)continue; /* 休止 */
    deg=Math.max(0,Math.min(steps.length+2,deg+[-2,-1,-1,0,1,1,2][Math.floor(rng()*7)]));
    const oct=Math.floor(deg/steps.length);
    motif.push({midi:base+steps[deg%steps.length]+12*oct,bar,step});
  }
  if(!motif.length)motif.push({midi:base,bar:0,step:0});
  return motif;
}
/* 動機轉 TAB 草稿：揀品位最細嘅可彈位置（<=15 品），音高必須吻合 */
function motifToTab(motif,tuningMidi){
  const steps=32;
  const cells=Array.from({length:tuningMidi.length},()=>Array(steps).fill(null));
  for(const m of motif){
    const col=m.bar*8+m.step;
    if(col<0||col>=steps)continue;
    let best=null;
    tuningMidi.forEach((open,s)=>{
      const fret=m.midi-open;
      if(fret>=0&&fret<=15&&(!best||fret<best.fret))best={s,fret};
    });
    if(best)cells[best.s][col]=best.fret;
  }
  return{steps,cells};
}
if(typeof module!=="undefined"&&module.exports){
  Object.assign(module.exports,{LOOP_TEMPLATES,LOOP_STYLES,loopChords,suggestedScale,defaultWork,
    validateWork,parseWorksImport,transposeBars,barChordName,chordChartText,tabMidi,tabToText,
    generateMotif,motifToTab});
}

/* ===== v1.5.0 AI 創作：純邏輯（解析/驗證/降級/本機生成，唔掂 DOM） ===== */
const AI_PROVIDERS={
  agnes:{id:"agnes",name:"Agnes AI",endpoint:"https://apihub.agnes-ai.com/v1",model:"agnes-3.0-flash"},
  custom:{id:"custom",name:"Custom",endpoint:"",model:""}
};
const CHORD_ALIASES={m:"min",min:"min",minor:"min",maj:"maj",major:"maj","":"maj","7":"7",maj7:"maj7",M7:"maj7",min7:"min7",m7:"min7",m7b5:"m7b5",dim:"dim",aug:"aug",sus2:"sus2",sus4:"sus4",add9:"add9","9":"9"};
function parseNoteName(name){
  if(typeof name!=="string")return null;
  const m=name.trim().match(/^([A-Ga-g])([#b♯♭]?)(-?\d)?$/);if(!m)return null;
  let p=NOTE_NAMES.indexOf(m[1].toUpperCase());if(p<0)return null;
  if(m[2]==="#"||m[2]==="♯")p+=1;if(m[2]==="b"||m[2]==="♭")p-=1;
  const oct=m[3]===undefined?4:parseInt(m[3],10);
  return (oct+1)*12+p;
}
function cleanText(v,max){return typeof v==="string"?v.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,max||200):"";}
function extractAiJson(text){
  if(typeof text!=="string")return null;
  const fenced=text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const cand=fenced?fenced[1]:text;
  const a=cand.indexOf("{"),b=cand.lastIndexOf("}");
  if(a<0||b<=a)return null;
  try{return JSON.parse(cand.slice(a,b+1));}catch(e){return null;}
}
function normalizeAiOpts(o){
  o=o||{};
  return{mood:cleanText(o.mood,120),instrument:INSTRUMENTS[o.instrument]?o.instrument:"guitar",
    level:["beginner","intermediate","advanced"].includes(o.level)?o.level:"beginner",
    key:Number.isInteger(o.key)?pc(o.key):0,bpm:Math.max(50,Math.min(180,Math.round(+o.bpm)||90)),
    style:LOOP_STYLES[o.style]?o.style:"folk",bars:[4,8,12,16].includes(o.bars)?o.bars:4,
    lang:["zh-Hant","zh-Hans","en"].includes(o.lang)?o.lang:"zh-Hant"};
}
const LYRIC_BANK={
 "zh-Hant":[["晨光慢慢照入窗，琴弦輕輕響","我哋一步一步行，唔使急住趕"],["雨停咗，街燈仲未熄","心入面有首歌，慢慢唱俾你聽"],["海風吹過舊碼頭，影子拉到好長","將想念寫成旋律，陪我行落去"],["夜晚靜靜，星星眨下眼","每粒音都係約定，明天再見"]],
 "zh-Hans":[["晨光慢慢照入窗，琴弦轻轻响","我们一步一步走，不用急着赶"],["雨停了，街灯还没熄","心里面有首歌，慢慢唱给你听"],["海风吹过旧码头，影子拉得好长","把想念写成旋律，陪我走下去"],["夜晚静静，星星眨下眼","每粒音都是约定，明天再见"]],
 en:[["Morning light through the window, strings hum soft and low","Step by step we find the way, no need to rush or go"],["Rain has stopped, the streetlights glow","There's a song inside my heart, I'll sing it soft and slow"],["Sea breeze over the old pier, shadows stretching long","Turn the missing into melody and carry it along"],["Quiet night and blinking stars above","Every note is a promise, see you tomorrow, love"]]};
function localGenerateIdea(rawOpts,rng){
  const o=normalizeAiOpts(rawOpts);rng=rng||Math.random;
  const tplId=o.style==="jazz"?"jazz251":o.style==="rock"?"folk":o.style==="funk"?"minorPop":(o.level==="advanced"?"andalusian":"pop");
  const seq=loopChords(o.key,tplId);
  const bars=[];for(let i=0;i<o.bars;i++){const c=seq[i%seq.length];bars.push({root:c.root,type:c.type,beats:4,name:c.name});}
  const sug=suggestedScale(o.key,tplId);
  const motif=[];const perBar=generateMotif(sug.root,sug.scale,rng);
  for(let bar=0;bar<o.bars;bar++)for(const m of perBar)if(m.bar===bar%4)
    motif.push({midi:m.midi,bar,step:m.step});
  const melody=motif.map(m=>({midi:m.midi,note:noteName(m.midi,FLAT_KEYS.has(o.key))+(Math.floor(m.midi/12)-1),beat:m.bar*4+m.step*0.5,dur:0.5}));
  const bassline=bars.map((b,i)=>({bar:i,beat:i*4,note:noteName(b.root,FLAT_KEYS.has(o.key))+"2",midi:36+b.root,
    line:[noteName(b.root,FLAT_KEYS.has(o.key)),noteName(b.root+7,FLAT_KEYS.has(o.key)),noteName(b.root+12,FLAT_KEYS.has(o.key))].join(" – ")}));
  const bank=LYRIC_BANK[o.lang]||LYRIC_BANK["zh-Hant"];
  const lyrics=bank[Math.floor(rng()*bank.length)].slice();
  if(o.mood)lyrics.push(o.lang==="en"?("Theme: "+o.mood):("主題："+o.mood));
  const tips=o.lang==="en"?["Play the progression slowly at "+o.bpm+" BPM, one bar each.","Sing the melody, then find it on your instrument.","Record one take and listen back."]:
    o.lang==="zh-Hans"?["用 "+o.bpm+" BPM 慢速弹进行，每小节一个和弦。","先唱旋律，再在乐器上找出来。","录一次，回听找卡住的位置。"]:
    ["用 "+o.bpm+" BPM 慢速彈進行，每小節一個和弦。","先唱旋律，再喺樂器上面搵返出嚟。","錄一次，回聽邊度卡住。"];
  return{source:"local",title:o.mood||(o.lang==="en"?"New idea":"新靈感"),key:o.key,bpm:o.bpm,style:o.style,
    instrument:o.instrument,level:o.level,bars,melody,bassline,lyrics,tips,corrected:[]};
}
/* AI 回覆驗證：唔合格部分用本機降級，永遠回傳可安全套用嘅結構 */
function sanitizeAiIdea(raw,rawOpts,rng){
  const o=normalizeAiOpts(rawOpts);
  const local=localGenerateIdea(o,rng);
  if(!raw||typeof raw!=="object")return{...local,source:"local",corrected:["all"]};
  const corrected=[];
  let bars=null;
  if(Array.isArray(raw.bars||raw.chords)){
    const list=raw.bars||raw.chords;const out=[];
    for(const b of list.slice(0,16)){
      let root=null,type=null,beats=4;
      if(typeof b==="string"){const mm=b.trim().match(/^([A-G][#b]?)(.*)$/);if(mm){root=pc(parseNoteName(mm[1]));type=CHORD_ALIASES[(mm[2]||"").trim()];}}
      else if(b&&typeof b==="object"){
        root=Number.isInteger(b.root)?pc(b.root):(typeof b.root==="string"?pc(parseNoteName(b.root)):null);
        type=CHORD_TYPES[b.type]?b.type:CHORD_ALIASES[String(b.type||"").trim()];
        beats=Math.max(1,Math.min(8,Math.round(+b.beats)||4));
      }
      if(root===null||root===undefined||!type){corrected.push("chord");continue;}
      out.push({root,type,beats,name:chordName(root,type,FLAT_KEYS.has(o.key))});
    }
    if(out.length){bars=[];for(let i=0;i<o.bars;i++)bars.push({...out[i%out.length]});if(out.length!==o.bars)corrected.push("bars");}
  }
  if(!bars){bars=local.bars;corrected.push("chords");}
  let melody=null;
  if(Array.isArray(raw.melody)){
    const out=[];const totalBeats=o.bars*4;
    for(const n of raw.melody.slice(0,128)){
      if(!n||typeof n!=="object")continue;
      let midi=Number.isInteger(n.midi)?n.midi:parseNoteName(n.note||n.name||"");
      if(midi===null||midi===undefined)continue;
      while(midi<48)midi+=12;while(midi>84)midi-=12;
      const beat=Math.max(0,Math.min(totalBeats-0.25,Math.round((+n.beat||0)*4)/4));
      const dur=Math.max(0.25,Math.min(4,+n.dur||0.5));
      out.push({midi,note:noteName(midi,FLAT_KEYS.has(o.key))+(Math.floor(midi/12)-1),beat,dur});
    }
    if(out.length>=2)melody=out.sort((a,b)=>a.beat-b.beat);
  }
  if(!melody){melody=local.melody;corrected.push("melody");}
  const strList=(v,max,len)=>Array.isArray(v)?v.map(x=>cleanText(x,len)).filter(Boolean).slice(0,max):[];
  const lyrics=strList(raw.lyrics,6,120);if(!lyrics.length)corrected.push("lyrics");
  const tips=strList(raw.tips||raw.practice,6,160);if(!tips.length)corrected.push("tips");
  let bassline=local.bassline;
  if(Array.isArray(raw.bassline)&&raw.bassline.length){
    const lines=raw.bassline.slice(0,o.bars).map((x,i)=>({bar:i,beat:i*4,
      note:cleanText(typeof x==="string"?x:(x&&x.note)||"",12)||local.bassline[i].note,
      midi:36+bars[i].root,line:cleanText(typeof x==="string"?x:(x&&(x.line||x.notes))||"",60)||local.bassline[i].line}));
    if(lines.length)while(lines.length<o.bars)lines.push(local.bassline[lines.length]);
    bassline=lines;
  }
  return{source:"ai",title:cleanText(raw.title,60)||local.title,key:o.key,bpm:o.bpm,style:o.style,
    instrument:o.instrument,level:o.level,bars,melody,bassline,
    lyrics:lyrics.length?lyrics:local.lyrics,tips:tips.length?tips:local.tips,corrected};
}
function buildAiPrompt(rawOpts){
  const o=normalizeAiOpts(rawOpts);
  const langName=o.lang==="en"?"English":o.lang==="zh-Hans"?"Simplified Chinese":"Traditional Chinese (Hong Kong wording)";
  return{system:"You are a music creation assistant. Reply with ONLY one JSON object, no markdown, no explanation. "+
    "All chords must use root note names (C, C#, Db...) and type one of: "+Object.keys(CHORD_TYPES).join(",")+". "+
    "Melody notes must include note name with octave (e.g. E4), beat (0-based, 4 beats per bar) and dur in beats. "+
    "Lyrics must be original lines you invent now; never quote existing songs.",
    user:"Create an original "+o.bars+"-bar idea. Mood/theme: "+(o.mood||"gentle morning")+
    ". Instrument: "+o.instrument+". Level: "+o.level+". Key: "+noteName(o.key)+
    ". BPM: "+o.bpm+". Style: "+o.style+". Reply language for lyrics/tips: "+langName+
    '. JSON shape: {"title":"...","bars":[{"root":"C","type":"maj","beats":4}],'+
    '"melody":[{"note":"E4","beat":0,"dur":0.5}],"bassline":[{"note":"C2","line":"C - G - C"}],'+
    '"lyrics":["line1","line2"],"tips":["tip1","tip2"]} with exactly '+o.bars+" bars."};
}
function ideaToWork(idea){
  const o=normalizeAiOpts(idea);
  const w=defaultWork(o.instrument);
  w.title=(idea.title||"").slice(0,80);w.key=o.key;w.bpm=o.bpm;w.style=o.style;w.beats=4;
  w.bars=idea.bars.map(b=>({root:b.root,type:b.type,beats:b.beats||4}));
  const tuning=TUNINGS[INSTRUMENTS[o.instrument].defaultTuning].midi;
  const steps=Math.min(128,Math.max(16,o.bars*8));
  const cells=Array.from({length:tuning.length},()=>Array(steps).fill(null));
  w.motif=[];
  for(const n of idea.melody||[]){
    const col=Math.round(n.beat*2);if(col<0||col>=steps)continue;
    w.motif.push({midi:n.midi,bar:Math.floor(n.beat/4),step:Math.round((n.beat%4)*2)});
    let best=null;tuning.forEach((open,s)=>{const f=n.midi-open;
      if(f>=0&&f<=15&&(!best||f<best.fret))best={s,fret:f};});
    if(best)cells[best.s][col]=best.fret;
  }
  w.tab={steps,cells};
  w.notes=[(idea.lyrics||[]).join("\n"),(idea.tips||[]).map(x=>"• "+x).join("\n")].filter(Boolean).join("\n\n").slice(0,2000);
  return validateWork(w)||w;
}
/* 匯出剔除任何 Key/秘密欄位（遞迴） */
function stripSecrets(v){
  if(Array.isArray(v))return v.map(stripSecrets);
  if(v&&typeof v==="object"){const out={};
    for(const k of Object.keys(v)){
      if(/api[-_]?key|secret|token|password|authorization|credential/i.test(k))continue;
      out[k]=stripSecrets(v[k]);}
    return out;}
  return v;
}
if(typeof module!=="undefined"&&module.exports){
  Object.assign(module.exports,{AI_PROVIDERS,parseNoteName,extractAiJson,normalizeAiOpts,
    localGenerateIdea,sanitizeAiIdea,buildAiPrompt,ideaToWork,stripSecrets});
}



/* ===== v1.4.1 錄音扒譜＋MIDI：純邏輯（可 Node 測試，唔掂 DOM） ===== */
/* FFT 自相關音高偵測：調音器同扒譜共用。回傳 {freq,confidence,rms} 或 null */
function fftInPlace(re,im){
  const n=re.length;
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1;
    for(;j&bit;bit>>=1)j^=bit;
    j^=bit;
    if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}
  }
  for(let len=2;len<=n;len<<=1){
    const ang=-2*Math.PI/len,wr=Math.cos(ang),wi=Math.sin(ang);
    for(let i=0;i<n;i+=len){
      let cwr=1,cwi=0;
      for(let k=0;k<len/2;k++){
        const ur=re[i+k],ui=im[i+k];
        const vr=re[i+k+len/2]*cwr-im[i+k+len/2]*cwi;
        const vi=re[i+k+len/2]*cwi+im[i+k+len/2]*cwr;
        re[i+k]=ur+vr;im[i+k]=ui+vi;
        re[i+k+len/2]=ur-vr;im[i+k+len/2]=ui-vi;
        const nwr=cwr*wr-cwi*wi;cwi=cwr*wi+cwi*wr;cwr=nwr;
      }
    }
  }
}
function detectPitch(buf,sampleRate,opts){
  opts=opts||{};
  const minFreq=opts.minFreq||30,maxFreq=opts.maxFreq||1500,rmsThresh=opts.rmsThresh||0.012;
  let rms=0,mean=0;
  for(let i=0;i<buf.length;i++)mean+=buf[i];
  mean/=buf.length;
  for(let i=0;i<buf.length;i++){const v=buf[i]-mean;rms+=v*v;}
  rms=Math.sqrt(rms/buf.length);
  if(rms<rmsThresh)return null;
  let n=1;while(n<buf.length*2)n<<=1;
  const re=new Float64Array(n),im=new Float64Array(n);
  for(let i=0;i<buf.length;i++){
    const win=0.5-0.5*Math.cos(2*Math.PI*i/(buf.length-1)); /* Hann */
    re[i]=(buf[i]-mean)*win;
  }
  fftInPlace(re,im);
  for(let i=0;i<n;i++){re[i]=re[i]*re[i]+im[i]*im[i];im[i]=0;}
  /* IFFT = conj(FFT(conj))/n；功率譜係實數，直接 FFT 再取實部/n */
  fftInPlace(re,im);
  const corr=i=>re[i]/n;
  const c0=corr(0);
  if(c0<=0)return null;
  /* 重疊長度正規化：補償大 lag（低音）自相關衰減，上限 1 */
  const val=lag=>Math.min(1,(corr(lag)/c0)/Math.max(0.25,1-lag/buf.length));
  const minLag=Math.max(2,Math.floor(sampleRate/maxFreq));
  const maxLag=Math.min(buf.length-2,Math.ceil(sampleRate/minFreq));
  if(maxLag<=minLag)return null;
  let globalMax=-1;
  for(let lag=minLag;lag<=maxLag;lag++)globalMax=Math.max(globalMax,val(lag));
  if(globalMax<0.35)return null;
  /* 揀第一個夠強嘅局部峰，避免倍週期（低八度）誤判 */
  const thresh=Math.max(0.5,globalMax*0.88);
  let bestLag=-1;
  for(let lag=minLag+1;lag<maxLag;lag++){
    const v=val(lag);
    if(v<thresh||corr(lag)<corr(lag-1)||corr(lag)<corr(lag+1))continue;
    /* prominence：真週期峰之前必有波谷；低音平滑段嘅假峰冇，藉此排除 */
    const lookback=Math.max(3,Math.floor(lag*0.3));
    let trough=Infinity;
    for(let k=Math.max(minLag,lag-lookback);k<lag;k++)trough=Math.min(trough,val(k));
    if(v-trough>=0.15){bestLag=lag;break;}
  }
  if(bestLag<0){
    let bv=-1;
    for(let lag=minLag;lag<=maxLag;lag++){const v=val(lag);if(v>bv){bv=v;bestLag=lag;}}
  }
  /* 拋物線插值精修 */
  let shift=0;
  if(bestLag>minLag&&bestLag<maxLag){
    const a=val(bestLag-1),b=val(bestLag),c=val(bestLag+1);
    const den=a-2*b+c;
    if(den!==0)shift=Math.max(-1,Math.min(1,0.5*(a-c)/den));
  }
  const freq=sampleRate/(bestLag+shift);
  if(freq<minFreq*0.9||freq>maxFreq*1.1)return null;
  return{freq,confidence:Math.max(0,Math.min(1,val(bestLag))),rms};
}
function autoCorrelate(buf,sampleRate){
  const p=detectPitch(buf,sampleRate);
  return p?p.freq:-1;
}
/* 單音扒譜：逐幀音高 -> 中值平滑 -> 音符分段。只適合單音旋律 */
function analyzeNotes(samples,sampleRate,opts){
  opts=opts||{};
  const startSec=Math.max(0,opts.startSec||0);
  const endSec=Math.min(samples.length/sampleRate,opts.endSec||samples.length/sampleRate);
  const frameSize=opts.frameSize||4096;
  const hop=opts.hop||1024;
  const minDur=opts.minDur||0.12;
  const frames=[];
  const startSample=Math.floor(startSec*sampleRate),endSample=Math.floor(endSec*sampleRate);
  for(let pos=startSample;pos+frameSize<=endSample;pos+=hop){
    const frame=samples.subarray?samples.subarray(pos,pos+frameSize):samples.slice(pos,pos+frameSize);
    const p=detectPitch(frame,sampleRate,opts);
    const time=(pos+frameSize/2)/sampleRate;
    if(p&&p.confidence>=0.45){
      frames.push({time,midiFloat:69+12*Math.log2(p.freq/440),confidence:p.confidence});
    }else frames.push({time,midiFloat:null,confidence:0});
  }
  /* 中值平滑（5 幀，只計有聲幀） */
  const smoothed=frames.map((f,i)=>{
    if(f.midiFloat===null)return f;
    const vals=[];
    for(let k=Math.max(0,i-2);k<=Math.min(frames.length-1,i+2);k++)
      if(frames[k].midiFloat!==null)vals.push(frames[k].midiFloat);
    vals.sort((a,b)=>a-b);
    return{time:f.time,midiFloat:vals[Math.floor(vals.length/2)],confidence:f.confidence};
  });
  const hopSec=hop/sampleRate;
  const notes=[];
  let cur=null,gap=0;
  const flush=()=>{
    if(cur&&cur.dur>=minDur){
      notes.push({midi:cur.midi,name:noteName(cur.midi)+String(Math.floor(cur.midi/12)-1),
        start:+cur.start.toFixed(3),dur:+cur.dur.toFixed(3),
        confidence:+Math.max(0,Math.min(1,cur.confSum/cur.count)).toFixed(2)});
    }
    cur=null;gap=0;
  };
  for(const f of smoothed){
    const midi=f.midiFloat===null?null:Math.round(f.midiFloat);
    if(midi!==null&&cur&&midi===cur.midi){
      cur.dur=f.time-cur.start+hopSec;cur.confSum+=f.confidence;cur.count++;gap=0;
    }else if(midi===null&&cur&&gap<2){
      gap++;cur.dur=f.time-cur.start+hopSec;
    }else{
      flush();
      if(midi!==null)cur={midi,start:f.time,dur:hopSec,confSum:f.confidence,count:1};
    }
  }
  flush();
  return notes;
}
function clampRate(r){return Math.max(0.25,Math.min(1.5,+r||1));}
function clampAB(a,b,duration){
  const d=Math.max(0,+duration||0);
  let A=a===null||a===undefined?null:Math.max(0,Math.min(d,+a));
  let B=b===null||b===undefined?null:Math.max(0,Math.min(d,+b));
  if(A!==null&&B!==null&&B<=A){const tmp=A;A=B;B=tmp;if(B<=A)B=Math.min(d,A+0.1);}
  return{a:A,b:B};
}
/* 扒譜音符 -> TAB 草稿：最細品位位置，唔啱音域就移八度，仍唔得就跳過並計數 */
function notesToTab(notes,tuningMidi,opts){
  opts=opts||{};
  const bpm=Math.max(40,Math.min(208,opts.bpm||90));
  const stepSec=60/bpm/2; /* 八分音符一步 */
  const base=notes.length?Math.min(...notes.map(n=>n.start)):0;
  let maxCol=0;
  const placedNotes=notes.map(n=>{
    const col=Math.max(0,Math.round((n.start-base)/stepSec));
    maxCol=Math.max(maxCol,col);
    return{...n,col};
  });
  const steps=Math.max(16,Math.min(128,Math.ceil((maxCol+1)/16)*16));
  const cells=Array.from({length:tuningMidi.length},()=>Array(steps).fill(null));
  let placed=0,skipped=0,shifted=0;
  for(const n of placedNotes){
    if(n.col>=steps){skipped++;continue;}
    let best=null;
    for(const shift of[0,-12,12,-24,24]){
      tuningMidi.forEach((open,s)=>{
        const fret=n.midi+shift-open;
        if(fret>=0&&fret<=15&&(!best||Math.abs(shift)<Math.abs(best.shift)||
          (Math.abs(shift)===Math.abs(best.shift)&&fret<best.fret)))
          best={s,fret,shift};
      });
      if(best)break;
    }
    if(!best){skipped++;continue;}
    if(cells[best.s][n.col]!==null&&cells[best.s][n.col]!==best.fret){
      /* 同格已有音：試其他弦 */
      let alt=null;
      tuningMidi.forEach((open,s)=>{
        const fret=n.midi+best.shift-open;
        if(fret>=0&&fret<=15&&cells[s][n.col]===null&&(!alt||fret<alt.fret))alt={s,fret};
      });
      if(!alt){skipped++;continue;}
      cells[alt.s][n.col]=alt.fret;
    }else cells[best.s][n.col]=best.fret;
    if(best.shift!==0)shifted++;
    placed++;
  }
  return{steps,cells,placed,skipped,shifted};
}
/* ===== MIDI（SMF format 1）純 JS 寫入 ===== */
function midiVlq(value){
  let v=Math.max(0,Math.floor(value));
  const bytes=[v&0x7f];v>>=7;
  while(v>0){bytes.unshift((v&0x7f)|0x80);v>>=7;}
  return bytes;
}
function safeFileName(name,fallback){
  const clean=String(name||"").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"").trim().slice(0,60);
  return clean||fallback||"stringpath";
}
const MIDI_PPQ=480;
function buildMidi(spec){
  const bpm=Math.max(20,Math.min(300,Math.round(spec.bpm||90)));
  const beats=spec.beats===3?3:4;
  const enc=s=>[...new TextEncoder().encode(String(s||"").slice(0,64))];
  const u16=v=>[(v>>8)&0xff,v&0xff];
  const u32=v=>[(v>>>24)&0xff,(v>>>16)&0xff,(v>>>8)&0xff,v&0xff];
  function trackChunk(events){
    /* events: {tick, bytes[]}；同 tick 先 note-off 後 note-on 由呼叫者排序值 order 控制 */
    events.sort((a,b)=>a.tick-b.tick||(a.order||0)-(b.order||0));
    const data=[];let last=0;
    for(const e of events){
      data.push(...midiVlq(e.tick-last),...e.bytes);
      last=e.tick;
    }
    data.push(0x00,0xff,0x2f,0x00); /* End of Track */
    return[...enc("MTrk"),...u32(data.length),...data];
  }
  const mpq=Math.round(60000000/bpm);
  const metaEvents=[
    {tick:0,order:0,bytes:[0xff,0x03,...midiVlq(enc(spec.title||"StringPath HK").length),...enc(spec.title||"StringPath HK")]},
    {tick:0,order:1,bytes:[0xff,0x51,0x03,(mpq>>16)&0xff,(mpq>>8)&0xff,mpq&0xff]},
    {tick:0,order:2,bytes:[0xff,0x58,0x04,beats,2,24,8]}
  ];
  const tracks=[trackChunk(metaEvents)];
  for(const tr of spec.tracks||[]){
    const ch=Math.max(0,Math.min(15,tr.channel||0));
    const events=[
      {tick:0,order:0,bytes:[0xff,0x03,...midiVlq(enc(tr.name||"Track").length),...enc(tr.name||"Track")]}
    ];
    if(ch!==9&&Number.isInteger(tr.program))
      events.push({tick:0,order:1,bytes:[0xc0|ch,Math.max(0,Math.min(127,tr.program))]});
    for(const n of tr.notes||[]){
      const midi=Math.max(0,Math.min(127,Math.round(n.midi)));
      const startTick=Math.max(0,Math.round((n.start||0)*MIDI_PPQ));
      const durTicks=Math.max(30,Math.round((n.dur||0.5)*MIDI_PPQ));
      const vel=Math.max(1,Math.min(127,Math.round(n.vel||90)));
      events.push({tick:startTick,order:2,bytes:[0x90|ch,midi,vel]});
      events.push({tick:startTick+durTicks,order:1,bytes:[0x80|ch,midi,0]});
    }
    tracks.push(trackChunk(events));
  }
  const header=[...enc("MThd"),...u32(6),...u16(1),...u16(tracks.length),...u16(MIDI_PPQ)];
  return new Uint8Array([...header,...tracks.flat()]);
}
/* 和弦小節 -> MIDI 軌（和弦/Bass/鼓，按風格簡化節奏） */
function barsToMidiTracks(bars,styleKey,beatsPerBar){
  const style=LOOP_STYLES[styleKey]||LOOP_STYLES.folk;
  const chordNotes=[],bassNotes=[],drumNotes=[];
  let barStart=0;
  bars.forEach((bar,bi)=>{
    const next=bars[(bi+1)%bars.length];
    const tones=CHORD_TYPES[bar.type].steps.map(s=>55+bar.root+s);
    for(const step of style.chord){
      const beat=step/4;if(beat>=bar.beats)continue;
      const swingOff=(step%4===2)?style.swing*0.25:0;
      if(style.chordMode==="arp"){
        const m=tones[(step/2)%tones.length]+12;
        chordNotes.push({midi:m,start:barStart+beat+swingOff,dur:0.45,vel:78});
      }else if(style.chordMode==="power"){
        [0,7,12].forEach(iv=>chordNotes.push({midi:48+bar.root+iv,start:barStart+beat,dur:0.8,vel:88}));
      }else{
        tones.forEach((m,i)=>chordNotes.push({midi:m,start:barStart+beat+swingOff+i*0.01,
          dur:style.chordMode==="strum"?0.9:0.4,vel:76}));
      }
    }
    style.bass.forEach((step,idx)=>{
      const beat=step/4;if(beat>=bar.beats)return;
      const swingOff=(step%4===2)?style.swing*0.25:0;
      let midi=36+bar.root;
      if(style.bassMode==="rootFifth")midi+=idx%2?7:0;
      else if(style.bassMode==="eighths")midi+=(idx%4===2)?12:0;
      else if(style.bassMode==="funk")midi+=[0,12,0,7,10][idx%5];
      else if(style.bassMode==="walking"){
        const third=(bar.type.startsWith("min")||bar.type==="m7b5"||bar.type==="dim")?3:4;
        midi+=[0,third,7,0][idx%4];
        if(idx===3)midi=36+next.root-1;
      }
      bassNotes.push({midi,start:barStart+beat+swingOff,dur:0.42,vel:96});
    });
    const drumMap=[[style.kick,36,104],[style.snare,38,96],[style.hat,42,70]];
    for(const[steps,note,vel]of drumMap)for(const step of steps){
      const beat=step/4;if(beat>=bar.beats)continue;
      const swingOff=(step%4===2)?style.swing*0.25:0;
      drumNotes.push({midi:note,start:barStart+beat+swingOff,dur:0.12,vel});
    }
    barStart+=bar.beats;
  });
  return[
    {name:"Chords",channel:0,program:24,notes:chordNotes},
    {name:"Bass",channel:1,program:33,notes:bassNotes},
    {name:"Drums",channel:9,notes:drumNotes}
  ];
}
function workToMidi(work){
  const tracks=barsToMidiTracks(work.bars,work.style,work.beats);
  const tuning=TUNINGS[INSTRUMENTS[work.instrument].defaultTuning].midi;
  const tabNotes=[];
  for(let i=0;i<work.tab.steps;i++)for(let s=0;s<tuning.length;s++){
    const midi=tabMidi(tuning,s,work.tab.cells[s][i]);
    if(midi!==null)tabNotes.push({midi,start:i*0.5,dur:0.45,vel:92});
  }
  if(!tabNotes.length&&work.motif&&work.motif.length)
    work.motif.forEach(m=>tabNotes.push({midi:m.midi,start:m.bar*work.beats+m.step*0.5,dur:0.45,vel:92}));
  tracks.push({name:"TAB / Melody",channel:2,program:24,notes:tabNotes});
  return buildMidi({title:work.title||"StringPath work",bpm:work.bpm,beats:work.beats,tracks});
}
function loopToMidi(keyPc,templateId,bpm,beats,styleKey){
  const bars=loopChords(keyPc,templateId).map(c=>({...c,beats}));
  return buildMidi({title:"StringPath loop "+(LOOP_TEMPLATES[templateId]||LOOP_TEMPLATES.pop).en,
    bpm,beats,tracks:barsToMidiTracks(bars,styleKey,beats)});
}
function notesToMidi(notes,bpm,title){
  const spb=60/Math.max(20,Math.min(300,bpm||90));
  const base=notes.length?Math.min(...notes.map(n=>n.start)):0;
  return buildMidi({title:title||"StringPath transcription",bpm:bpm||90,beats:4,
    tracks:[{name:"Transcribed melody",channel:0,program:24,
      notes:notes.map(n=>({midi:n.midi,start:(n.start-base)/spb,
        dur:Math.max(0.1,n.dur/spb),vel:Math.round(60+50*(n.confidence||0.7))}))}]});
}
if(typeof module!=="undefined"&&module.exports){
  Object.assign(module.exports,{detectPitch,autoCorrelate,analyzeNotes,clampRate,clampAB,
    notesToTab,midiVlq,safeFileName,buildMidi,barsToMidiTracks,workToMidi,loopToMidi,notesToMidi,MIDI_PPQ});
}


const DIAG=[
 {q:{zh:"你而家彈到咩程度？",hans:"你现在弹到什么程度？",en:"How would you describe your playing?"},opts:[{zh:"未彈過／啱啱開始",hans:"未弹过／刚刚开始",en:"Never played / just starting",s:0},{zh:"識幾個和弦",hans:"识几个和弦",en:"A few chords",s:1},{zh:"可以彈完成首歌",hans:"可以弹完整首歌",en:"Can play full songs",s:2},{zh:"識即興同樂理",hans:"识即兴同乐理",en:"Improvise & theory",s:3}]},
 {q:{zh:"封閉和弦（barre）你點？",hans:"封闭和弦（barre）你点？",en:"Barre chords?"},opts:[{zh:"未聽過",hans:"未听过",en:"Never heard of them",s:0},{zh:"試過但唔響",hans:"试过但不响",en:"Tried, not clean yet",s:1},{zh:"大致彈到",hans:"大致弹到",en:"Mostly clean",s:2},{zh:"全頸都得",hans:"全颈都得",en:"All over the neck",s:3}]},
 {q:{zh:"音階你識幾多？",hans:"音阶你识几多？",en:"Scales?"},opts:[{zh:"唔識",hans:"不识",en:"None",s:0},{zh:"五聲音階一個格",hans:"五声音阶一个格",en:"One pentatonic box",s:1},{zh:"大小調全頸",hans:"大小调全颈",en:"Major/minor across neck",s:2},{zh:"調式都識用",hans:"调式都识用",en:"Modes too",s:3}]},
 {q:{zh:"樂理方面呢？",hans:"乐理方面呢？",en:"Music theory?"},opts:[{zh:"零",hans:"零",en:"None",s:0},{zh:"識音名同和弦名",hans:"识音名同和弦名",en:"Note & chord names",s:1},{zh:"明順階和弦",hans:"明顺阶和弦",en:"Diatonic chords",s:2},{zh:"明 ii-V-I 同替代",hans:"明 ii-V-I 同替代",en:"ii–V–I & substitution",s:3}]},
 {q:{zh:"節奏感如何？",hans:"节奏感如何？",en:"Rhythm?"},opts:[{zh:"跟唔到拍",hans:"跟不到拍",en:"Can't follow a beat yet",s:0},{zh:"跟到節拍器慢速",hans:"跟到节拍器慢速",en:"Slow metronome OK",s:1},{zh:"切分都跟到",hans:"切分都跟到",en:"Syncopation OK",s:2},{zh:"複雜節奏都穩",hans:"复杂节奏都稳",en:"Complex rhythms steady",s:3}]},
 {q:{zh:"聽力呢？",hans:"听力呢？",en:"Ear?"},opts:[{zh:"分唔到高低",hans:"分不到高低",en:"Can't tell high/low yet",s:0},{zh:"分到大調小調感覺",hans:"分到大调小调感觉",en:"Major vs minor feel",s:1},{zh:"聽得出進行",hans:"听得出进行",en:"Hear progressions",s:2},{zh:"可以扒譜",hans:"可以扒谱",en:"Can transcribe",s:3}]},
 {q:{zh:"你彈咗幾耐？",hans:"你弹咗几耐？",en:"How long have you played?"},opts:[{zh:"未開始",hans:"未开始",en:"Not started",s:0},{zh:"幾個月",hans:"几个月",en:"A few months",s:1},{zh:"一至三年",hans:"一至三年",en:"1–3 years",s:2},{zh:"三年以上",hans:"三年以上",en:"3+ years",s:3}]},
 {q:{zh:"你嘅目標係？",hans:"你的目标系？",en:"Your goal?"},opts:[{zh:"彈到第一首歌",hans:"弹到第一首歌",en:"Play my first song",s:0},{zh:"自彈自唱",hans:"自弹自唱",en:"Sing & play",s:1},{zh:"入樂隊／即興",hans:"入乐队／即兴",en:"Band / improvisation",s:2},{zh:"專業演出／教學",hans:"专业演出／教学",en:"Pro performance / teaching",s:3}]}
];

/* ===== App 狀態（資料只存裝置；進度分樂器） ===== */
if(typeof document!=="undefined"){
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const DEFAULT_STATE={courseVersion:2,todayChecks:{date:"",keys:[]},works:[],activeWorkId:null,settings:{lang:"zh-Hant",mode:"general",font:"standard",hc:false,reduceMotion:false,leftHand:false,instrument:"guitar"},
 progress:{guitar:{completed:[],stars:0,minutes:0,sessions:0,level:null},ukulele:{completed:[],stars:0,minutes:0,sessions:0,level:null},bass:{completed:[],stars:0,minutes:0,sessions:0,level:null}}};
let state=loadState();
function loadState(){
  try{const raw=localStorage.getItem("stringpath-hk-v1");if(!raw)return structuredClone(DEFAULT_STATE);
    const p=JSON.parse(raw);const s=structuredClone(DEFAULT_STATE);
    Object.assign(s.settings,p.settings||{});
    for(const k of Object.keys(s.progress))Object.assign(s.progress[k],(p.progress||{})[k]||{});
    s.works=Array.isArray(p.works)?p.works.map(validateWork).filter(Boolean):[];
    s.activeWorkId=p.activeWorkId||null;if(p.todayChecks&&Array.isArray(p.todayChecks.keys))s.todayChecks=p.todayChecks;
    if(p.courseVersion!==2)migrateLegacyProgress(s.progress);
    s.courseVersion=2;
    return s;}catch(e){return structuredClone(DEFAULT_STATE);}
}
function save(){try{localStorage.setItem("stringpath-hk-v1",JSON.stringify(state));}catch(e){}}
const lang=()=>state.settings.lang;
const t=k=>(I18N[lang()]||I18N["zh-Hant"])[k]||I18N["zh-Hant"][k]||k;
const inst=()=>INSTRUMENTS[state.settings.instrument]||INSTRUMENTS.guitar;
const prog=()=>state.progress[inst().id];
const loc=(obj)=>obj[lang()==="zh-Hans"?"hans":lang()==="en"?"en":"zh"]||obj.zh;
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.remove("hidden");clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.add("hidden"),2600);}

/* 音訊：用戶手勢先建立/恢復 AudioContext（iOS） */
let AC=null,unlockEl=null,unlocking=false;
function audio(){try{if(navigator.audioSession)navigator.audioSession.type="playback";}catch(e){}
  if(!AC)AC=new (window.AudioContext||window.webkitAudioContext)();
  if(AC.state!=="running"){AC.resume();if(!unlocking)unlockAudio();}return AC;}
async function unlockAudio(){if(unlocking)return AC;unlocking=true;try{if(navigator.audioSession)navigator.audioSession.type="playback";}catch(e){}
  const ac=audio();
  try{const b=ac.createBuffer(1,1,22050),src=ac.createBufferSource();src.buffer=b;src.connect(ac.destination);src.start(0);}catch(e){}
  try{if(!unlockEl){unlockEl=new Audio("data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=");unlockEl.setAttribute("playsinline","");}unlockEl.volume=0.01;await unlockEl.play();}catch(e){}
  try{await ac.resume();}catch(e){}unlocking=false;return ac;}
["pointerdown","touchend","click"].forEach(ev=>document.addEventListener(ev,()=>{if(!AC||AC.state!=="running")unlockAudio();},{passive:true}));
function pluck(midi,when=0,vol=0.5,dur=1.6){
  const ac=audio(),t0=ac.currentTime+when,f=midiFreq(midi);
  const o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain(),fl=ac.createBiquadFilter();
  o.type="triangle";o.frequency.value=f;o2.type="sine";o2.frequency.value=f*2;
  fl.type="lowpass";fl.frequency.value=Math.min(6000,f*6);
  g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(vol,t0+0.01);
  g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
  const g2=ac.createGain();g2.gain.value=0.35;
  o.connect(fl);o2.connect(g2);g2.connect(fl);fl.connect(g);g.connect(ac.destination);
  o.start(t0);o2.start(t0);o.stop(t0+dur+0.1);o2.stop(t0+dur+0.1);
}
function click(when,accent){const ac=audio(),t0=ac.currentTime+when,o=ac.createOscillator(),g=ac.createGain();
  o.type="sine";o.frequency.value=accent?1560:1040;g.gain.setValueAtTime(accent?0.9:0.65,t0);
  g.gain.exponentialRampToValueAtTime(0.0001,t0+0.12);o.connect(g);g.connect(ac.destination);o.start(t0);o.stop(t0+0.14);}

/* ===== v1.2.0 伴奏引擎：lookahead 排程（唔用 setInterval 逐拍發聲，避免漂移） ===== */
function pluckAt(midi,t0,vol,dur,dest){
  const ac=audio(),f=midiFreq(midi);
  const o=ac.createOscillator(),o2=ac.createOscillator(),g=ac.createGain(),fl=ac.createBiquadFilter();
  o.type="triangle";o.frequency.value=f;o2.type="sine";o2.frequency.value=f*2;
  fl.type="lowpass";fl.frequency.value=Math.min(6000,f*6);
  g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(vol,t0+0.01);
  g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
  const g2=ac.createGain();g2.gain.value=0.35;
  o.connect(fl);o2.connect(g2);g2.connect(fl);fl.connect(g);g.connect(dest||ac.destination);
  o.start(t0);o2.start(t0);o.stop(t0+dur+0.1);o2.stop(t0+dur+0.1);
  return[o,o2];
}
let noiseBuf=null;
function noiseSource(){
  const ac=audio();
  if(!noiseBuf){noiseBuf=ac.createBuffer(1,ac.sampleRate*0.5,ac.sampleRate);
    const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const src=ac.createBufferSource();src.buffer=noiseBuf;return src;
}
function drumAt(kind,t0,vol,dest){
  const ac=audio(),g=ac.createGain();g.connect(dest);
  if(kind==="kick"){
    const o=ac.createOscillator();o.type="sine";
    o.frequency.setValueAtTime(150,t0);o.frequency.exponentialRampToValueAtTime(45,t0+0.12);
    g.gain.setValueAtTime(vol,t0);g.gain.exponentialRampToValueAtTime(0.0001,t0+0.22);
    o.connect(g);o.start(t0);o.stop(t0+0.25);
  }else{
    const src=noiseSource(),fl=ac.createBiquadFilter();
    if(kind==="snare"){fl.type="bandpass";fl.frequency.value=1800;fl.Q.value=0.8;
      g.gain.setValueAtTime(vol*0.8,t0);g.gain.exponentialRampToValueAtTime(0.0001,t0+0.16);}
    else{fl.type="highpass";fl.frequency.value=7000;
      g.gain.setValueAtTime(vol*0.35,t0);g.gain.exponentialRampToValueAtTime(0.0001,t0+0.05);}
    src.connect(fl);fl.connect(g);src.start(t0);src.stop(t0+0.25);
  }
}
function chordVoicing(root,type){
  const base=55+root;
  return CHORD_TYPES[type].steps.map(s=>{let m=base+s;while(m>74)m-=12;return m;});
}
/* 通用伴奏排程器：Loop 模板同創作台作品共用
   cfg={bars:[{root,type,beats,name}],bpm,beatsPerBar,styleKey,countIn,mute2,loops(0=無限),
        tracks:{drums:{on,vol},bass:{on,vol},chord:{on,vol}},onBar,onStop} */
const loopPlayer={playing:false,timer:null,master:null,sources:[],cfg:null,step:0,nextTime:0,barCount:0};
function stopLoopPlayer(){
  if(loopPlayer.timer){clearInterval(loopPlayer.timer);loopPlayer.timer=null;}
  loopPlayer.sources.forEach(o=>{try{o.stop();}catch(e){}});
  loopPlayer.sources=[];
  if(loopPlayer.master){try{loopPlayer.master.disconnect();}catch(e){}loopPlayer.master=null;}
  const was=loopPlayer.playing;loopPlayer.playing=false;
  if(was&&loopPlayer.cfg&&loopPlayer.cfg.onStop)loopPlayer.cfg.onStop();
  loopPlayer.cfg=null;
}
function scheduleStep(cfg,bar,barIdx,stepInBar,t0,silent){
  const style=LOOP_STYLES[cfg.styleKey]||LOOP_STYLES.folk;
  const stepsPerBar=cfg.beatsPerBar*4;
  const stepDur=60/cfg.bpm/4;
  let t=t0;
  if(style.swing&&stepInBar%4===2)t+=stepDur*style.swing; /* swing 八分 */
  if(silent)return;
  const nextBar=cfg.bars[(barIdx+1)%cfg.bars.length];
  const tr=cfg.tracks;
  if(tr.drums.on){
    if(style.kick.includes(stepInBar))drumAt("kick",t,tr.drums.vol,loopPlayer.master);
    if(style.snare.includes(stepInBar))drumAt("snare",t,tr.drums.vol*(stepInBar%4===0?1:0.45),loopPlayer.master);
    if(style.hat.includes(stepInBar))drumAt("hat",t,tr.drums.vol*(stepInBar%4===0?1:0.6),loopPlayer.master);
  }
  if(tr.bass.on&&style.bass.includes(stepInBar)){
    const rootMidi=36+bar.root;
    let midi=rootMidi;
    const idx=style.bass.indexOf(stepInBar);
    if(style.bassMode==="rootFifth")midi=rootMidi+(idx%2?7:0);
    else if(style.bassMode==="eighths")midi=rootMidi+(stepInBar===14?12:0);
    else if(style.bassMode==="funk")midi=rootMidi+[0,12,7,0,10][idx%5];
    else if(style.bassMode==="walking"){
      const third=(bar.type.startsWith("min")||bar.type==="m7b5"||bar.type==="dim")?3:4;
      const approach=36+nextBar.root-1;
      midi=[rootMidi,rootMidi+third,rootMidi+7,approach][idx%4];
    }
    loopPlayer.sources.push(...pluckAt(midi,t,tr.bass.vol*0.85,Math.min(0.55,stepDur*3.4),loopPlayer.master));
  }
  if(tr.chord.on&&style.chord.includes(stepInBar)){
    const tones=chordVoicing(bar.root,bar.type);
    if(style.chordMode==="strum")tones.forEach((m,i)=>loopPlayer.sources.push(...pluckAt(m,t+i*0.018,tr.chord.vol*0.34,stepDur*3.6,loopPlayer.master)));
    else if(style.chordMode==="arp"){
      const m=tones[(stepInBar/2)%tones.length];
      loopPlayer.sources.push(...pluckAt(m+12,t,tr.chord.vol*0.4,stepDur*2.6,loopPlayer.master));
    }
    else if(style.chordMode==="power"){
      [36+12+bar.root,36+19+bar.root,36+24+bar.root].forEach(m=>
        loopPlayer.sources.push(...pluckAt(m,t,tr.chord.vol*0.4,stepDur*3.2,loopPlayer.master)));
    }
    else{ /* comp / stab：短促和弦 */
      tones.forEach(m=>loopPlayer.sources.push(...pluckAt(m,t,tr.chord.vol*0.3,stepDur*1.5,loopPlayer.master)));
    }
  }
}
function startLoopPlayer(cfg){
  stopLoopPlayer();
  const ac=audio();
  loopPlayer.master=ac.createGain();loopPlayer.master.gain.value=0.9;
  loopPlayer.master.connect(ac.destination);
  loopPlayer.cfg=cfg;loopPlayer.playing=true;
  loopPlayer.step=cfg.countIn?-cfg.beatsPerBar*4:0; /* 負數=倒數小節 */
  loopPlayer.barCount=0;
  loopPlayer.nextTime=ac.currentTime+0.08;
  const totalBars=cfg.bars.length;
  /* 每小節拍數可不同：預先計 segment，循環長度 = 各小節步數總和 */
  const segSteps=cfg.bars.map(b=>(b.beats||cfg.beatsPerBar)*4);
  const segStart=[];let cycleSteps=0;
  segSteps.forEach(n=>{segStart.push(cycleSteps);cycleSteps+=n;});
  const tick=()=>{
    if(!loopPlayer.playing)return;
    const stepDur=60/cfg.bpm/4;
    while(loopPlayer.nextTime<ac.currentTime+0.14){
      const step=loopPlayer.step;
      const stepsPerBar=cfg.beatsPerBar*4;
      if(step<0){ /* 倒數：每拍 click */
        if(step%4===0){
          click(Math.max(0,loopPlayer.nextTime-ac.currentTime),step===-stepsPerBar);
          const beatNum=cfg.beatsPerBar+Math.floor(step/4);
          setTimeout(()=>{if(loopPlayer.playing&&cfg.onBar)cfg.onBar({countIn:beatNum});},
            Math.max(0,(loopPlayer.nextTime-ac.currentTime)*1000));
        }
      }else{
        if(cfg.loops>0&&step>=cfg.loops*cycleSteps){
          const endAt=loopPlayer.nextTime;
          setTimeout(()=>{if(loopPlayer.cfg===cfg)stopLoopPlayer();},
            Math.max(0,(endAt-ac.currentTime)*1000));
          clearInterval(loopPlayer.timer);loopPlayer.timer=null;
          return;
        }
        const cycle=Math.floor(step/cycleSteps),pos=step%cycleSteps;
        let barIdx=0;
        for(let i=0;i<totalBars;i++)if(pos>=segStart[i]&&pos<segStart[i]+segSteps[i])barIdx=i;
        const stepInBar=pos-segStart[barIdx];
        const globalBar=cycle*totalBars+barIdx;
        const bar=cfg.bars[barIdx];
        const silent=cfg.mute2&&(Math.floor(globalBar/2)%2===1);
        scheduleStep(cfg,bar,barIdx,stepInBar,loopPlayer.nextTime,silent);
        if(stepInBar===0){
          const info={barIdx,globalBar,bar,next:cfg.bars[(barIdx+1)%totalBars],silent};
          setTimeout(()=>{if(loopPlayer.playing&&cfg.onBar)cfg.onBar(info);},
            Math.max(0,(loopPlayer.nextTime-ac.currentTime)*1000));
        }
      }
      loopPlayer.nextTime+=stepDur;loopPlayer.step++;
    }
  };
  tick();
  loopPlayer.timer=setInterval(tick,25);
}


/* 導航 */
let currentPage="today",currentTool="fretboard",currentLevel="L0",currentLesson=null;
function gotoPage(p){if(p!=="practice"&&typeof stopLoopPlayer==="function")stopLoopPlayer();currentPage=p;$$(".page").forEach(el=>el.classList.toggle("active",el.id==="page-"+p));
  $$(".bottom-nav button").forEach(b=>b.classList.toggle("active",b.dataset.page===p));window.scrollTo({top:0});}
$$(".bottom-nav button").forEach(b=>b.addEventListener("click",()=>gotoPage(b.dataset.page)));
document.addEventListener("click",e=>{const g=e.target.closest("[data-goto]");if(g){gotoPage(g.dataset.goto);if(g.dataset.tool)selectTool(g.dataset.tool);if(g.dataset.card){const map={ai:"#aiCard",loop:"#loopCard",studio:"#studioCard"};const el=$(map[g.dataset.card]||"");if(el)setTimeout(()=>el.scrollIntoView({behavior:"smooth"}),60);}}});

/* 設定套用 */
function applySettings(){
  document.body.dataset.mode=state.settings.mode;
  document.body.dataset.font=state.settings.font;
  document.body.classList.toggle("hc",state.settings.hc);
  document.body.classList.toggle("reduce-motion",state.settings.reduceMotion);
  document.documentElement.lang=lang()==="en"?"en":lang();
  $("#langSel").value=lang();
  $("#modeBtn").textContent=state.settings.mode==="general"?t("advanced"):t("general");
  $$("[data-i18n]").forEach(el=>{el.textContent=t(el.dataset.i18n);});
  renderInstSwitch();renderToday();renderCourses();renderTools();renderPractice();renderMe();
}
$("#langSel").addEventListener("change",e=>{state.settings.lang=e.target.value;save();applySettings();});
$("#modeBtn").addEventListener("click",()=>{state.settings.mode=state.settings.mode==="general"?"advanced":"general";save();applySettings();});
function renderInstSwitch(){
  $("#instSwitch").innerHTML=Object.values(INSTRUMENTS).map(i=>
    `<button type="button" data-inst="${i.id}" class="${i.id===inst().id?"active":""}" aria-pressed="${i.id===inst().id}">${esc(loc(i))}</button>`).join("");
  $$("#instSwitch button").forEach(b=>b.addEventListener("click",()=>{
    state.settings.instrument=b.dataset.inst;currentLesson=null;
    currentLevel=prog().level&&/^L[0-5]$/.test(prog().level)?prog().level:"L0";
    save();applySettings();toast(loc(inst()));
  }));
}

/* 今日 */
function nextLesson(){const done=new Set(prog().completed);return LESSONS[inst().id].find((l,i)=>!done.has(i))||null;}
function heroArtSVG(){
  const id=inst().id,strings=id==="ukulele"?4:id==="bass"?4:6;
  const body=id==="bass"?"#14756c":id==="ukulele"?"#e8a33d":"#b96a2c";
  const neck=id==="bass"?150:id==="ukulele"?86:118, scale=id==="ukulele"?0.82:1;
  let lines="";for(let i=0;i<strings;i++){const x=88+(i-(strings-1)/2)*7;lines+=`<line x1="${x}" y1="18" x2="${x}" y2="178" stroke="#fff3d6" stroke-width="${i===0?2.2:1.2}" opacity=".9"/>`;}
  let frets="";for(let i=0;i<5;i++){const y=34+i*22;frets+=`<line x1="66" y1="${y}" x2="110" y2="${y}" stroke="#5b3a22" stroke-width="2" opacity=".55"/>`;}
  return `<svg viewBox="0 0 176 196" role="img" aria-label="${esc(loc(inst()))}">
    <circle cx="88" cy="96" r="78" fill="#f6dfba" opacity=".28"/>
    <g transform="translate(88 98) scale(${scale}) rotate(-18) translate(-88 -98)">
    <rect x="76" y="6" width="24" height="34" rx="9" fill="#5b3a22"/>
    <rect x="72" y="34" width="32" height="${neck}" rx="6" fill="#7a4a26"/>
    <path d="M88 104c-30-16-58 2-58 30 0 24 20 42 44 42 10 0 18-3 24-8 8 6 18 8 28 4 22-8 28-38 12-56-12-14-32-18-50-12z" fill="${body}"/>
    <circle cx="88" cy="140" r="17" fill="#2b1a05"/><circle cx="88" cy="140" r="21" fill="none" stroke="#f6dfba" stroke-width="3"/>
    ${frets}${lines}</g></svg>`;
}
function renderToday(){
  const p=prog(),total=LESSONS[inst().id].length,pct=total?Math.round(p.completed.length/total*100):0;
  $("#heroArt").innerHTML=heroArtSVG();
  $("#heroStats").innerHTML=`
    <div class="progress-line"><div class="progress-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div><b>${pct}%</b></div>
    <p class="stat-line"><span>★ ${p.stars} ${t("stars")}</span><span>${p.completed.length}/${total} ${t("doneLessons")}</span><span>${p.minutes} ${t("practiceMin")}</span>${p.level?`<span>${esc(p.level)}</span>`:""}</p>`;
  const nl=nextLesson();
  const today=new Date().toISOString().slice(0,10);
  if(state.todayChecks.date!==today)state.todayChecks={date:today,keys:[]};
  const cards=[
    {k:"tune",h:t("planTune"),d:t("planTuneD"),act:`data-goto="tools" data-tool="tuner"`},
    {k:"lesson",h:t("planLesson"),d:nl?loc(nl):t("todayDone"),act:`data-goto="courses"`},
    {k:"ear",h:t("planEar"),d:t("planEarD"),act:`data-goto="practice"`},
    {k:"change",h:t("planChange"),d:t("planChangeD"),act:`data-goto="practice"`}
  ];
  $("#todayPlan").innerHTML=cards.map((c,i)=>{const done=state.todayChecks.keys.includes(c.k);return `
    <div class="plan-row ${done?"done":""}">
      <button class="plan-check" type="button" data-plancheck="${c.k}" aria-pressed="${done}" aria-label="${esc(c.h)} ${t("planDone")}">${done?"✓":i+1}</button>
      <button class="plan-main" type="button" ${c.act}><strong>${esc(c.h)}</strong><span>${esc(c.d)}</span></button>
      <span class="plan-arrow" aria-hidden="true">›</span>
    </div>`;}).join("");
  $$("#todayPlan [data-plancheck]").forEach(b=>b.addEventListener("click",()=>{
    const k=b.dataset.plancheck,keys=state.todayChecks.keys,i=keys.indexOf(k);
    if(i>=0)keys.splice(i,1);else keys.push(k);save();renderToday();
  }));
  const icons={tuner:"◎",metronome:"♩",fretboard:"▦",chords:"♫",identify:"?",circle:"◐",progression:"→",loop:"↻",studio:"✎",ai:"✦"};
  const order=["ai","tuner","metronome","fretboard","chords","identify","circle","progression","loop","studio"];
  const tools=order.map(id=>toolDefs().find(x=>x.id===id)).filter(Boolean);
  $("#quickTools").innerHTML=tools.map(x=>`
    <button class="quick-tile" type="button" data-goto="${x.page||"tools"}" ${x.page?`data-card="${x.id}"`:`data-tool="${x.id}"`}>
      <span class="quick-icon" aria-hidden="true">${icons[x.id]||"♪"}</span><span>${esc(t(x.label))}</span>
    </button>`).join("");
}
$("#startTodayBtn").addEventListener("click",()=>{gotoPage("tools");selectTool("tuner");});
/* 診斷 */
let diagStep=0,diagScore=0;
$("#diagBtn").addEventListener("click",()=>{diagStep=0;diagScore=0;renderDiag();$("#diagBox").classList.remove("hidden");$("#diagBox").scrollIntoView({behavior:"smooth"});});
function renderDiag(){
  const box=$("#diagBox");
  if(diagStep>=DIAG.length){
    const lvl=diagScore<=3?"L0":diagScore<=7?"L1":diagScore<=11?"L2":diagScore<=15?"L3":diagScore<=19?"L4":"L5";
    prog().level=lvl;save();renderToday();
    box.innerHTML=`<h3>${t("diagTitle")}</h3><p>${t("diagResult")}：<strong class="big-display">${lvl} · ${esc(loc(inst()))}</strong></p>
      <button class="btn primary" type="button" id="diagGo">${t("open")} ${t("courses")}</button>
      <button class="btn" type="button" id="diagRetry">${t("diagAgain")}</button>`;
    $("#diagGo").addEventListener("click",()=>{currentLevel=lvl;gotoPage("courses");renderCourses();});
    $("#diagRetry").addEventListener("click",()=>{diagStep=0;diagScore=0;renderDiag();});
    return;
  }
  const q=DIAG[diagStep];
  box.innerHTML=`<h3>${t("diagTitle")} ${diagStep+1}/${DIAG.length}</h3><p>${t("diagIntro")}</p><p><strong>${esc(loc(q.q))}</strong></p>
    <div class="quiz-opts">${q.opts.map((o,i)=>`<button class="btn" type="button" data-diag="${i}">${esc(loc(o))}</button>`).join("")}</div>`;
  $$("#diagBox [data-diag]").forEach(b=>b.addEventListener("click",()=>{diagScore+=q.opts[+b.dataset.diag].s;diagStep++;renderDiag();}));
}

/* 課程 */
function lessonTitle(l){return loc(l);}
function lessonGoal(l){return lang()==="en"?l.goalEn:lang()==="zh-Hans"?toHans(l.goal):l.goal;}
function lessonText(s){return lang()==="zh-Hans"?toHans(s):s;}
function renderCourses(){
  const tabs=LEVELS;
  if(!tabs.some(x=>x.id===currentLevel))currentLevel=tabs[0].id;
  const doneAll=new Set(prog().completed);
  $("#levelTabs").innerHTML=tabs.map(x=>{const idx=LESSONS[inst().id].map((l,i)=>({l,i})).filter(y=>y.l.level===x.id);const dn=idx.filter(y=>doneAll.has(y.i)).length;
    return `<button type="button" role="tab" data-level="${x.id}" class="${x.id===currentLevel?"active":""} ${dn===idx.length&&idx.length?"complete":""}" aria-selected="${x.id===currentLevel}"><span class="node">${dn===idx.length&&idx.length?"✓":x.id}</span><span class="node-label">${esc(loc(x).replace(/^L\d\s*/,""))}</span><small>${dn}/${idx.length}</small></button>`;}).join("");
  $$("#levelTabs button").forEach(b=>b.addEventListener("click",()=>{currentLevel=b.dataset.level;currentLesson=null;renderCourses();}));
  const done=new Set(prog().completed);
  const items=LESSONS[inst().id].map((l,i)=>({l,i})).filter(x=>x.l.level===currentLevel);
  $("#lessonList").innerHTML=items.map(({l,i})=>`
    <button type="button" class="lesson ${done.has(i)?"done":""}" data-lesson="${i}">
      <span class="num">${done.has(i)?"✓":i+1}</span>
      <span><h3>${esc(lessonTitle(l))}</h3><p>${esc(lessonGoal(l))}</p></span>
      ${done.has(i)?`<span class="tick">★ ${t("completed")}</span>`:""}
    </button>`).join("");
  $$("#lessonList [data-lesson]").forEach(b=>b.addEventListener("click",()=>{currentLesson=+b.dataset.lesson;renderLessonDetail();}));
  renderLessonDetail();
}
function renderLessonDetail(){
  const box=$("#lessonDetail");
  if(currentLesson===null||!LESSONS[inst().id][currentLesson]){box.classList.add("hidden");box.innerHTML="";return;}
  const l=LESSONS[inst().id][currentLesson],done=prog().completed.includes(currentLesson);
  box.classList.remove("hidden");
  const en=lang()==="en";
  const stepsHtml=en?`<ol><li>Goal: ${esc(l.goalEn)}</li><li>Work slowly, one small step at a time; accuracy before speed.</li><li>Repeat the practice below until it feels steady, then mark the lesson done.</li></ol><p class="muted">${t("enStepsNote")}</p>`
    :`<ol>${l.steps.map(s=>`<li>${esc(lessonText(s))}</li>`).join("")}</ol>`;
  box.innerHTML=`<h2>${esc(lessonTitle(l))}</h2>
    <p><strong>${t("goal")}：</strong>${esc(lessonGoal(l))}</p>
    <h3>${t("steps")}</h3>${stepsHtml}
    ${en?`<p><strong>${t("practiceTask")}：</strong>Short, focused practice on the goal above. Rest if your hands hurt.</p><p><strong>${t("mistake")}：</strong>Rushing. Slow down until every note is clean.</p><p><strong>${t("doneStandard")}：</strong>You can do it slowly and steadily once through.</p>`
    :`<p><strong>${t("practiceTask")}：</strong>${esc(lessonText(l.practice))}</p>
    <p><strong>${t("mistake")}：</strong>${esc(lessonText(l.mistake))}</p>
    <p><strong>${t("doneStandard")}：</strong>${esc(lessonText(l.done))}</p>`}
    <div class="controls">
      <button class="btn primary" type="button" id="lessonDoneBtn">${done?t("undoDone"):t("markDone")+" ★"}</button>
      <button class="btn" type="button" id="lessonReadBtn">${t("readAloud")}</button>
    </div>`;
  $("#lessonDoneBtn").addEventListener("click",()=>{
    const p=prog(),i=p.completed.indexOf(currentLesson);
    if(i>=0)p.completed.splice(i,1);else p.completed.push(currentLesson);
    p.stars=Math.max(p.stars,p.completed.length); /* 星只升不跌 */
    save();renderCourses();renderToday();renderMe();toast(t("saved"));
  });
  $("#lessonReadBtn").addEventListener("click",()=>readAloud(l));
}
let reading=false;
function readAloud(l){
  if(!("speechSynthesis" in window)){toast(t("micUnsupported"));return;}
  if(reading){speechSynthesis.cancel();reading=false;return;}
  const text=lang()==="en"?[lessonTitle(l),l.goalEn,"Work slowly, one small step at a time."].join(". "):[lessonTitle(l),lessonGoal(l),...l.steps,l.practice].join("。");
  const sentences=text.split(/(?<=[。！？.!?])\s*/).filter(Boolean);
  const speak=()=>{
    const voices=speechSynthesis.getVoices();
    const want=lang()==="en"?"en":lang()==="zh-Hans"?"zh-CN":"zh-HK";
    const voice=voices.find(v=>v.lang===want)||voices.find(v=>v.lang&&v.lang.startsWith(want.slice(0,2)));
    reading=true;let idx=0;
    const next=()=>{if(!reading||idx>=sentences.length){reading=false;return;}
      const u=new SpeechSynthesisUtterance(sentences[idx++]);u.lang=want;if(voice)u.voice=voice;u.rate=0.92;
      u.onend=next;u.onerror=next;speechSynthesis.speak(u);};
    speechSynthesis.cancel();setTimeout(next,60);
  };
  if(speechSynthesis.getVoices().length===0){speechSynthesis.addEventListener("voiceschanged",speak,{once:true});setTimeout(()=>{if(!reading)speak();},600);}
  else speak();
}

/* ===== 工具 ===== */
function toolDefs(){return[
 {id:"fretboard",label:"toolFretboard",core:true,desc:{"zh-Hant":"全頸音階同調式，撳格發聲。","zh-Hans":"全颈音阶同调式，按格发声。",en:"Scales & modes across the neck, tap to hear."}},
 {id:"chords",label:"toolChords",core:true,desc:{"zh-Hant":"12 根音 × 12 種和弦，睇按法聽聲音。","zh-Hans":"12 根音 × 12 种和弦，看按法听声音。",en:"12 roots × 12 chord types with shapes."}},
 {id:"identify",label:"toolIdentify",core:false,desc:{"zh-Hant":"撳你嘅按法，話你知係咩和弦。","zh-Hans":"按你的按法，告诉你是什么和弦。",en:"Tap your shape, get the chord name."}},
 {id:"circle",label:"toolCircle",core:false,desc:{"zh-Hant":"調號、關係小調、順階和弦。","zh-Hans":"调号、关系小调、顺阶和弦。",en:"Key signatures and diatonic chords."}},
 {id:"progression",label:"toolProgression",core:false,desc:{"zh-Hant":"生成進行、轉調、Loop 播放。","zh-Hans":"生成进行、转调、Loop 播放。",en:"Generate, transpose and loop progressions."}},
 {id:"tuner",label:"toolTuner",core:true,desc:{"zh-Hant":"參考音加咪高峰即時音高。","zh-Hans":"参考音加麦克风即时音高。",en:"Reference tones plus mic pitch."}},
 {id:"metronome",label:"toolMetronome",core:true,desc:{"zh-Hant":"速度、拍號、細分、Tap 測速。","zh-Hans":"速度、拍号、细分、Tap 测速。",en:"Tempo, meter, subdivisions, tap tempo."}},
 {id:"loop",label:"toolLoop",core:true,page:"practice",desc:{"zh-Hant":"鼓＋Bass＋和弦伴奏，跟住練。","zh-Hans":"鼓＋Bass＋和弦伴奏，跟着练。",en:"Drums, bass & chords to play along."}},
 {id:"ai",label:"toolAi",core:true,page:"practice",desc:{"zh-Hant":"AI／本機生成進行、旋律同歌詞靈感。","zh-Hans":"AI／本机生成进行、旋律和歌词灵感。",en:"AI / on-device progression, melody & lyric ideas."}},
 {id:"studio",label:"toolStudio",core:true,page:"practice",desc:{"zh-Hant":"寫和弦譜、TAB 同旋律靈感。","zh-Hans":"写和弦谱、TAB 和旋律灵感。",en:"Chord charts, TAB and melody ideas."}}
];}
const toolState={root:9,scale:"minorPent",tuning:null,show:"note",chordRoot:0,chordType:"maj",
 idFrets:null,circleKey:0,progKey:0,progStyle:"pop",progShift:0};
function curTuning(){const i=inst();if(!toolState.tuning||!i.tunings.includes(toolState.tuning))toolState.tuning=i.defaultTuning;return TUNINGS[toolState.tuning];}
function rootOptions(sel){return NOTE_NAMES.map((n,i)=>`<option value="${i}" ${i===sel?"selected":""}>${n}</option>`).join("");}
function tuningOptions(){return inst().tunings.map(k=>`<option value="${k}" ${k===toolState.tuning?"selected":""}>${esc(loc(TUNINGS[k]))}</option>`).join("");}
function renderTools(){
  const defs=toolDefs().filter(x=>!x.page&&(state.settings.mode==="advanced"||x.core));
  if(!defs.some(x=>x.id===currentTool))currentTool="fretboard";
  const icons={fretboard:"▦",chords:"♫",identify:"?",circle:"◐",progression:"→",tuner:"◎",metronome:"♩"};
  const groups={fretboard:"groupSee",chords:"groupSee",identify:"groupSee",circle:"groupSee",progression:"groupPlay",tuner:"groupHear",metronome:"groupHear"};
  $("#toolGroup").textContent=t(groups[currentTool]||"groupSee")+" · "+t((defs.find(x=>x.id===currentTool)||defs[0]).label);
  $("#toolTabs").innerHTML=defs.map(x=>`<button type="button" role="tab" data-tool="${x.id}" class="${x.id===currentTool?"active":""}" aria-selected="${x.id===currentTool}"><span aria-hidden="true">${icons[x.id]||"♪"}</span> ${esc(t(x.label))}</button>`).join("");
  $$("#toolTabs button").forEach(b=>b.addEventListener("click",()=>selectTool(b.dataset.tool)));
  ({fretboard:renderFretboard,chords:renderChords,identify:renderIdentify,circle:renderCircle,
    progression:renderProgression,tuner:renderTuner,metronome:renderMetronome})[currentTool]();
}
function selectTool(id){currentTool=id;stopAllLoops();renderTools();}
function stopAllLoops(){stopMetronome();stopProgression();stopMic();stopLoopPlayer();if(typeof stopTabPlayer==="function")stopTabPlayer();}

/* 指板 */
function renderFretboard(){
  const tuning=curTuning(),root=toolState.root,scale=SCALES[toolState.scale];
  const pcs=scalePcs(root,toolState.scale);
  const rows=inst().displayReverse?[...tuning.midi].reverse():tuning.midi;
  const frets=Array.from({length:inst().fretCount+1},(_,i)=>i);
  const cols=state.settings.leftHand?[...frets].reverse():frets;
  $("#toolPanels").innerHTML=`<div class="card"><h3>${t("toolFretboard")} · ${esc(loc(inst()))}</h3>
    <div class="controls">
      <label>${t("root")}<select id="fbRoot">${rootOptions(root)}</select></label>
      <label>${t("scale")}<select id="fbScale">${Object.entries(SCALES).map(([k,v])=>`<option value="${k}" ${k===toolState.scale?"selected":""}>${esc(loc(v))}</option>`).join("")}</select></label>
      <label class="adv-only">${t("tuning")}<select id="fbTuning">${tuningOptions()}</select></label>
      <div class="seg" role="group" aria-label="display">
        <button type="button" data-show="note" class="${toolState.show==="note"?"active":""}">${t("showNote")}</button>
        <button type="button" data-show="interval" class="${toolState.show==="interval"?"active":""}">${t("showInterval")}</button>
      </div>
      <label class="switch"><input type="checkbox" id="fbLeft" ${state.settings.leftHand?"checked":""}>${t("leftHand")}</label>
    </div>
    <p class="muted">${esc(noteName(root))} ${esc(loc(scale))}：${pcs.map(p=>noteName(p)).join(" · ")}</p>
    <div class="fret-wrap"><table class="fret" aria-label="fretboard"><thead><tr><th></th>${cols.map(f=>`<th>${f}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(open=>`<tr><th>${noteName(open)}</th>${cols.map(f=>{
      const midi=open+f,p=pc(midi),idx=pcs.indexOf(p),inScale=idx>=0,isRoot=p===root;
      const label=toolState.show==="note"?noteName(midi):(inScale?scale.deg[idx]:"·");
      return `<td><button type="button" class="fret-cell ${inScale?"in-scale":""} ${isRoot?"root":""}" data-midi="${midi}" aria-label="${noteName(midi)} ${f} ${t("fret")}">${label}${isRoot?"<small>R</small>":""}</button></td>`;
    }).join("")}</tr>`).join("")}</tbody></table></div></div>`;
  $("#fbRoot").addEventListener("change",e=>{toolState.root=+e.target.value;renderFretboard();});
  $("#fbScale").addEventListener("change",e=>{toolState.scale=e.target.value;renderFretboard();});
  const ft=$("#fbTuning");if(ft)ft.addEventListener("change",e=>{toolState.tuning=e.target.value;renderFretboard();});
  $$("#toolPanels [data-show]").forEach(b=>b.addEventListener("click",()=>{toolState.show=b.dataset.show;renderFretboard();}));
  $("#fbLeft").addEventListener("change",e=>{state.settings.leftHand=e.target.checked;save();renderFretboard();});
  $$("#toolPanels .fret-cell").forEach(b=>b.addEventListener("click",()=>pluck(+b.dataset.midi,0,0.55)));
}

/* 和弦圖 SVG */
function diagramSVG(frets){
  const n=frets.length,w=30*n+20,h=150,fretted=frets.filter(f=>f>0);
  const base=fretted.length&&Math.min(...fretted)>1?Math.min(...fretted):1;
  const rows=4;let s=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${frets.join(" ")}">`;
  for(let i=0;i<n;i++){const x=25+i*30;s+=`<line x1="${x}" y1="30" x2="${x}" y2="130" stroke="#5b3a22" stroke-width="2"/>`;
    const f=frets[i];const mark=f<0?"×":f===0?"○":"";
    if(mark)s+=`<text x="${x}" y="20" text-anchor="middle" font-size="16" font-weight="bold">${mark}</text>`;}
  for(let r=0;r<=rows;r++){const y=30+r*25;s+=`<line x1="25" y1="${y}" x2="${25+(n-1)*30}" y2="${y}" stroke="#5b3a22" stroke-width="${r===0&&base===1?6:2}"/>`;}
  if(base>1)s+=`<text x="4" y="48" font-size="13" font-weight="bold">${base}fr</text>`;
  frets.forEach((f,i)=>{if(f>0){const x=25+i*30,y=30+(f-base)*25+12.5;
    s+=`<circle cx="${x}" cy="${y}" r="10" fill="#0e4f4a"/><text x="${x}" y="${y+4}" text-anchor="middle" font-size="11" fill="#fff" font-weight="bold">${Math.min(4,Math.max(1,f-base+1))}</text>`;}});
  return s+"</svg>";
}
function playFrets(frets,tuning,style){
  const notes=frets.map((f,s)=>f<0?null:tuning.midi[s]+f).filter(x=>x!==null);
  notes.forEach((m,i)=>pluck(m,style==="arp"?i*0.28:i*0.045,0.5));
}
/* 和弦探索（Bass 顯示和弦音琶音，唔照搬結他按法） */
function renderChords(){
  const tuning=curTuning(),root=toolState.chordRoot,type=toolState.chordType;
  const pcs=chordPcs(root,type),isBass=inst().id==="bass";
  const voicings=isBass?[]:findVoicings(root,type,tuning.midi,3);
  $("#toolPanels").innerHTML=`<div class="card"><h3>${t("toolChords")} · ${esc(loc(inst()))}</h3>
    <div class="controls">
      <label>${t("root")}<select id="chRoot">${rootOptions(root)}</select></label>
      <label>${t("chordType")}<select id="chType">${Object.entries(CHORD_TYPES).map(([k,v])=>`<option value="${k}" ${k===type?"selected":""}>${esc(v.suffix||"maj")} (${v.formula})</option>`).join("")}</select></label>
      <label class="adv-only">${t("tuning")}<select id="chTuning">${tuningOptions()}</select></label>
    </div>
    <p class="big-display">${esc(chordName(root,type))}</p>
    <p>${t("notes")}：<strong>${pcs.map(p=>noteName(p)).join(" · ")}</strong>　${t("formula")}：${CHORD_TYPES[type].formula}</p>
    ${isBass?`<p class="muted">${lang()==="en"?"Bass plays chord tones one at a time — arpeggio below, root first.":"Bass 逐粒彈和弦音，以下係琶音，由根音開始。"}</p>
      <div class="controls"><button class="btn primary" type="button" id="bassArp">${t("arp")} ${t("play")}</button></div>`
    :`<h4>${t("voicings")}</h4><div class="chord-diagrams">${voicings.map((v,i)=>`
      <figure class="diagram">${diagramSVG(v.frets)}<figcaption>${v.frets.map(f=>f<0?"×":f).join(" ")}</figcaption>
      <div class="controls"><button class="btn small" type="button" data-strum="${i}">${t("strum")}</button>
      <button class="btn small" type="button" data-arp="${i}">${t("arp")}</button></div></figure>`).join("")}</div>`}
    </div>`;
  $("#chRoot").addEventListener("change",e=>{toolState.chordRoot=+e.target.value;renderChords();});
  $("#chType").addEventListener("change",e=>{toolState.chordType=e.target.value;renderChords();});
  const ct=$("#chTuning");if(ct)ct.addEventListener("change",e=>{toolState.tuning=e.target.value;renderChords();});
  $$("#toolPanels [data-strum]").forEach(b=>b.addEventListener("click",()=>playFrets(voicings[+b.dataset.strum].frets,tuning,"strum")));
  $$("#toolPanels [data-arp]").forEach(b=>b.addEventListener("click",()=>playFrets(voicings[+b.dataset.arp].frets,tuning,"arp")));
  const ba=$("#bassArp");if(ba)ba.addEventListener("click",()=>{
    const base=36+root;CHORD_TYPES[type].steps.forEach((s,i)=>pluck(base+s,i*0.32,0.6));
    pluck(base+12,CHORD_TYPES[type].steps.length*0.32,0.6);});
}
/* 和弦辨識 */
function renderIdentify(){
  const tuning=curTuning(),n=tuning.midi.length;
  if(!toolState.idFrets||toolState.idFrets.length!==n)
    toolState.idFrets=inst().id==="guitar"?[-1,3,2,0,1,0]:inst().id==="ukulele"?[0,0,0,3]:[-1,3,2,0].slice(0,n);
  const results=identifyChord(toolState.idFrets,tuning.midi);
  $("#toolPanels").innerHTML=`<div class="card"><h3>${t("toolIdentify")} · ${esc(loc(inst()))}</h3>
    <p>${t("identifyHint")}</p>
    <div class="controls"><label class="adv-only">${t("tuning")}<select id="idTuning">${tuningOptions()}</select></label></div>
    <div class="id-grid">${tuning.midi.map((open,s)=>`
      <label>${noteName(open)}<select data-idstring="${s}" aria-label="${noteName(open)}">
        <option value="-1" ${toolState.idFrets[s]===-1?"selected":""}>${t("mute")} ×</option>
        ${Array.from({length:16},(_,f)=>`<option value="${f}" ${toolState.idFrets[s]===f?"selected":""}>${f===0?t("openString")+" 0":f+" "+t("fret")}</option>`).join("")}
      </select></label>`).join("")}</div>
    <div class="controls"><button class="btn primary" type="button" id="idPlay">${t("play")}</button></div>
    <h4>${t("possible")}</h4>
    ${results.length?`<div class="kv">${results.slice(0,6).map(r=>`<span class="pill">${esc(r.name)} · ${r.exact?t("exactMatch"):t("missingFifth")}</span>`).join("")}</div>
      <p class="muted">${t("bass")}：${noteName(results[0].bassPc)} · ${t("notes")}：${results[0].pcs.map(p=>noteName(p)).join(" · ")}</p>`
    :`<p class="muted">—</p>`}
    </div>`;
  const it=$("#idTuning");if(it)it.addEventListener("change",e=>{toolState.tuning=e.target.value;toolState.idFrets=null;renderIdentify();});
  $$("#toolPanels [data-idstring]").forEach(sel=>sel.addEventListener("change",e=>{toolState.idFrets[+e.target.dataset.idstring]=+e.target.value;renderIdentify();}));
  $("#idPlay").addEventListener("click",()=>playFrets(toolState.idFrets,tuning,"strum"));
}
/* 五度圈 */
function renderCircle(){
  const key=toolState.circleKey,flat=FLAT_KEYS.has(key);
  const dia=diatonicChords(key);
  $("#toolPanels").innerHTML=`<div class="card"><h3>${t("toolCircle")}</h3>
    <div class="circle-wrap">
      <div class="circle" role="group" aria-label="circle of fifths">
        ${FIFTHS.map((k,i)=>{const a=(i*30-90)*Math.PI/180,x=50+42*Math.cos(a),y=50+42*Math.sin(a);
          return `<button type="button" data-key="${k}" class="${k===key?"active":""}" style="left:${x}%;top:${y}%" aria-pressed="${k===key}">${noteName(k,FLAT_KEYS.has(k))}</button>`;}).join("")}
        <div class="centre">${noteName(key,flat)}<br><small>${KEY_SIG[key]}</small></div>
      </div>
      <div>
        <p class="big-display">${noteName(key,flat)} ${lang()==="en"?"major":"大調"}</p>
        <p>${t("keySig")}：<strong>${KEY_SIG[key]}</strong>　${t("relMinor")}：<strong>${noteName(pc(key+9),flat)}m</strong></p>
        <h4>${t("diatonic")}</h4>
        <div class="kv">${dia.map(d=>`<span class="pill">${d.roman} · ${esc(d.name)}</span>`).join("")}</div>
        <div class="controls"><button class="btn" type="button" id="circlePlay">${t("play")} I–V–vi–IV</button></div>
      </div>
    </div></div>`;
  $$("#toolPanels [data-key]").forEach(b=>b.addEventListener("click",()=>{toolState.circleKey=+b.dataset.key;renderCircle();}));
  $("#circlePlay").addEventListener("click",()=>{const seq=progressionInKey(key,"pop");seq.forEach((c,i)=>{
    pluck(48+c.root,i*0.9,0.55);chordPcs(c.root,c.type).forEach(p=>pluck(60+p,i*0.9+0.05,0.28));});});
}
/* 和弦進行 */
let progTimer=null,progStep=0;
function stopProgression(){if(progTimer){clearInterval(progTimer);progTimer=null;}}
function renderProgression(){
  const key=pc(toolState.progKey+toolState.progShift);
  const seq=progressionInKey(key,toolState.progStyle);
  $("#toolPanels").innerHTML=`<div class="card"><h3>${t("toolProgression")} · ${esc(loc(inst()))}</h3>
    <div class="controls">
      <label>${t("key")}<select id="pgKey">${rootOptions(toolState.progKey)}</select></label>
      <label>${t("style")}<select id="pgStyle">${Object.entries(PROGRESSIONS).map(([k,v])=>`<option value="${k}" ${k===toolState.progStyle?"selected":""}>${esc(loc(v))}</option>`).join("")}</select></label>
      <label>${t("transpose")}<select id="pgShift">${[-2,-1,0,1,2].map(s=>`<option value="${s}" ${s===toolState.progShift?"selected":""}>${s>0?"+"+s:s}</option>`).join("")}</select></label>
    </div>
    <div class="kv" id="progChords">${seq.map((c,i)=>`<span class="pill" data-prog="${i}">${c.roman} · ${esc(c.name)}</span>`).join("")}</div>
    <div class="controls">
      <button class="btn primary" type="button" id="progPlay">${t("play")} Loop</button>
      <button class="btn" type="button" id="progStop">${t("stop")}</button>
    </div>
    ${inst().id==="bass"?`<p class="muted">${lang()==="en"?"Bass line: root – fifth – octave – fifth.":"Bassline：根音－五度－八度－五度。"}</p>`:""}
    </div>`;
  $("#pgKey").addEventListener("change",e=>{toolState.progKey=+e.target.value;renderProgression();});
  $("#pgStyle").addEventListener("change",e=>{toolState.progStyle=e.target.value;renderProgression();});
  $("#pgShift").addEventListener("change",e=>{toolState.progShift=+e.target.value;renderProgression();});
  $("#progStop").addEventListener("click",stopProgression);
  $("#progPlay").addEventListener("click",()=>{
    stopProgression();progStep=0;
    const playBar=()=>{
      const c=seq[progStep%seq.length];
      $$("#progChords .pill").forEach((el,i)=>el.style.outline=i===progStep%seq.length?"3px solid var(--amber)":"");
      if(inst().id==="bass"){
        const base=36+c.root;[0,7,12,7].forEach((iv,i)=>pluck(base+iv,i*0.45,0.65,0.5));
      }else{
        pluck(48+c.root,0,0.55);chordPcs(c.root,c.type).forEach(p=>pluck(60+p,0.04,0.3));
        chordPcs(c.root,c.type).forEach(p=>pluck(60+p,0.9,0.22));
      }
      progStep++;
    };
    playBar();progTimer=setInterval(playBar,1800);
  });
}

/* 調音器 */
let micStream=null,micRAF=null;
function stopMic(){if(micRAF)cancelAnimationFrame(micRAF);micRAF=null;
  if(micStream){micStream.getTracks().forEach(tr=>tr.stop());micStream=null;}}
function renderTuner(){
  const tuning=curTuning();
  $("#toolPanels").innerHTML=`<div class="card"><h3>${t("tuner")} · ${esc(loc(inst()))}</h3>
    <p>${t("tunerHint")}</p>
    ${inst().id==="bass"?`<p class="muted">${lang()==="en"?"Low bass notes are harder for phone mics — reference tones are more reliable.":"Bass 低音用手機咪較難測準，參考音會可靠啲。"}</p>`:""}
    <div class="controls"><label class="adv-only">${t("tuning")}<select id="tuTuning">${tuningOptions()}</select></label></div>
    <h4>${t("refTone")}</h4>
    <div class="quiz-opts">${tuning.midi.map(m=>`<button class="btn big" type="button" data-ref="${m}">${noteName(m)}<br><small>${midiFreq(m).toFixed(1)} Hz</small></button>`).join("")}</div>
    <div class="controls">
      <button class="btn primary" type="button" id="micBtn">${t("micStart")}</button>
      <button class="btn" type="button" id="micStopBtn">${t("micStop")}</button>
    </div>
    <p class="big-display" id="micNote">—</p>
    <div class="meter" aria-hidden="true"><div class="zone"></div><div class="needle" id="micNeedle"></div></div>
    <p class="feedback" id="micStatus" aria-live="polite"></p>
    </div>`;
  const tt=$("#tuTuning");if(tt)tt.addEventListener("change",e=>{toolState.tuning=e.target.value;renderTuner();});
  $$("#toolPanels [data-ref]").forEach(b=>b.addEventListener("click",()=>pluck(+b.dataset.ref,0,0.65,2.4)));
  $("#micStopBtn").addEventListener("click",()=>{stopMic();$("#micStatus").textContent="";$("#micNote").textContent="—";});
  $("#micBtn").addEventListener("click",async()=>{
    const status=$("#micStatus");
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){status.textContent=t("micUnsupported");return;}
    try{
      stopMic();
      micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false}});
      const ac=audio(),src=ac.createMediaStreamSource(micStream),an=ac.createAnalyser();
      an.fftSize=4096;src.connect(an);
      const buf=new Float32Array(an.fftSize);
      status.textContent=t("listening");
      const loop=()=>{
        an.getFloatTimeDomainData(buf);
        const f=autoCorrelate(buf,ac.sampleRate);
        if(f>25&&f<2000){
          const midiFloat=69+12*Math.log2(f/440),midi=Math.round(midiFloat);
          const cents=Math.round((midiFloat-midi)*100);
          $("#micNote").textContent=noteName(midi)+" "+(cents>0?"+":"")+cents+"¢";
          $("#micNeedle").style.left=Math.max(0,Math.min(100,50+cents))+"%";
          status.textContent=Math.abs(cents)<=6?t("inTune")+" ✓":cents>0?t("sharp"):t("flat");
          status.className="feedback"+(Math.abs(cents)<=6?" good":"");
        }
        micRAF=requestAnimationFrame(loop);
      };
      loop();
    }catch(e){status.textContent=t("micDenied");}
  });
}
/* 節拍器 */
const metro={bpm:80,beats:4,subdiv:1,playing:false,timer:null,beat:0,nextTime:0,taps:[]};
function stopMetronome(){metro.playing=false;if(metro.timer){clearInterval(metro.timer);metro.timer=null;}}
function renderMetronome(){
  $("#toolPanels").innerHTML=`<div class="card"><h3>${t("metronome")}</h3>
    <p class="big-display"><span id="bpmVal">${metro.bpm}</span> <small>BPM</small></p>
    <div class="controls">
      <label>${t("bpm")}<input type="range" id="bpmRange" min="40" max="208" value="${metro.bpm}" aria-label="BPM"></label>
      <label class="adv-only">${t("beats")}<select id="beatSel">${[2,3,4,6].map(b=>`<option ${b===metro.beats?"selected":""}>${b}</option>`).join("")}</select></label>
      <label class="adv-only">${t("subdiv")}<select id="subSel">${[1,2,3,4].map(b=>`<option value="${b}" ${b===metro.subdiv?"selected":""}>${b}</option>`).join("")}</select></label>
    </div>
    <div class="beat-dots" id="beatDots">${Array.from({length:metro.beats},(_,i)=>`<span class="${i===0?"accent":""}"></span>`).join("")}</div>
    <div class="controls">
      <button class="btn primary big" type="button" id="metroBtn">${metro.playing?t("pause"):t("start")}</button>
      <button class="btn big" type="button" id="tapBtn">${t("tap")}</button>
    </div></div>`;
  $("#bpmRange").addEventListener("input",e=>{metro.bpm=+e.target.value;$("#bpmVal").textContent=metro.bpm;});
  const bs=$("#beatSel");if(bs)bs.addEventListener("change",e=>{metro.beats=+e.target.value;renderMetronome();});
  const ss=$("#subSel");if(ss)ss.addEventListener("change",e=>{metro.subdiv=+e.target.value;});
  $("#tapBtn").addEventListener("click",()=>{
    const now=performance.now();metro.taps=metro.taps.filter(x=>now-x<2500);metro.taps.push(now);
    if(metro.taps.length>1){const iv=(now-metro.taps[0])/(metro.taps.length-1);
      metro.bpm=Math.max(40,Math.min(208,Math.round(60000/iv)));
      $("#bpmVal").textContent=metro.bpm;$("#bpmRange").value=metro.bpm;}
  });
  $("#metroBtn").addEventListener("click",async()=>{
    if(metro.playing){stopMetronome();renderMetronome();return;}
    await unlockAudio();metro.playing=true;click(0,true);metro.beat=0;metro.nextTime=audio().currentTime+0.06;
    $("#metroBtn").textContent=t("pause");
    metro.timer=setInterval(()=>{
      const spb=60/metro.bpm/metro.subdiv;
      while(metro.nextTime<audio().currentTime+0.15){
        const beatIdx=Math.floor(metro.beat/metro.subdiv)%metro.beats;
        const isBeat=metro.beat%metro.subdiv===0;
        click(Math.max(0,metro.nextTime-audio().currentTime),isBeat&&beatIdx===0);
        if(isBeat){const delay=Math.max(0,(metro.nextTime-audio().currentTime)*1000);
          setTimeout(()=>{$$("#beatDots span").forEach((el,i)=>el.classList.toggle("on",i===beatIdx));},delay);}
        metro.nextTime+=spb;metro.beat++;
      }
    },25);
  });
}

/* ===== 練習 ===== */
const practice={timerMin:10,timerLeft:0,timerInt:null,earMode:"interval",earQ:null,earScore:0,earTotal:0,
 fretMode:"find",fretQ:null,fretScore:0,changeA:"C",changeB:"G",changeBpm:60,cycles:0,changeInt:null,changeSide:0};
function logPractice(minutes){const p=prog();p.minutes+=minutes;p.sessions+=1;save();renderToday();renderMe();}
function renderPractice(){
  renderAi();renderLoop();renderStudio();renderRecord();renderTimer();renderChange();renderEar();renderFretTrain();
}
function renderTimer(){
  const mm=String(Math.floor(practice.timerLeft/60)).padStart(2,"0"),ss=String(practice.timerLeft%60).padStart(2,"0");
  $("#timerCard").innerHTML=`<h3>${t("timerTitle")}</h3><p>${t("timerHint")}</p>
    <p class="big-display">${practice.timerLeft?mm+":"+ss:practice.timerMin+" "+t("min")}</p>
    <div class="seg">${[5,10,15,20].map(m=>`<button type="button" data-tmin="${m}" class="${practice.timerMin===m?"active":""}">${m} ${t("min")}</button>`).join("")}</div>
    <div class="controls">
      <button class="btn primary" type="button" id="timerStart">${practice.timerInt?t("pause"):t("start")}</button>
      <button class="btn" type="button" id="timerFinish">${t("finishEarly")}</button>
    </div>`;
  $$("#timerCard [data-tmin]").forEach(b=>b.addEventListener("click",()=>{practice.timerMin=+b.dataset.tmin;practice.timerLeft=0;renderTimer();}));
  $("#timerStart").addEventListener("click",()=>{
    if(practice.timerInt){clearInterval(practice.timerInt);practice.timerInt=null;renderTimer();return;}
    if(!practice.timerLeft)practice.timerLeft=practice.timerMin*60;
    practice.timerInt=setInterval(()=>{practice.timerLeft--;
      if(practice.timerLeft<=0){clearInterval(practice.timerInt);practice.timerInt=null;logPractice(practice.timerMin);toast(t("todayDone"));}
      renderTimer();},1000);
    renderTimer();
  });
  $("#timerFinish").addEventListener("click",()=>{
    const doneMin=Math.max(1,Math.round((practice.timerMin*60-practice.timerLeft)/60));
    clearInterval(practice.timerInt);practice.timerInt=null;practice.timerLeft=0;
    logPractice(doneMin);toast(t("saved"));renderTimer();
  });
}
function chordSelectOptions(sel){
  const common=inst().id==="ukulele"?["C","Am","F","G7","G","Dm","Em","A"]:inst().id==="bass"?["C","G","Am","F","Dm","Em"]:["C","G","Am","F","D","Em","A","E","Dm","G7"];
  return common.map(c=>`<option ${c===sel?"selected":""}>${c}</option>`).join("");
}
function parseChordName(name){
  const m=name.match(/^([A-G]#?)(.*)$/);if(!m)return{root:0,type:"maj"};
  const root=NOTE_NAMES.indexOf(m[1]);
  const type=Object.keys(CHORD_TYPES).find(k=>CHORD_TYPES[k].suffix===m[2])||"maj";
  return{root,type};
}
function renderChange(){
  $("#changeCard").innerHTML=`<h3>${t("changeTitle")} · ${esc(loc(inst()))}</h3>
    <div class="controls">
      <label>${t("chordA")}<select id="chA">${chordSelectOptions(practice.changeA)}</select></label>
      <label>${t("chordB")}<select id="chB">${chordSelectOptions(practice.changeB)}</select></label>
      <label>${t("bpm")}<input type="number" id="chBpm" min="30" max="160" value="${practice.changeBpm}"></label>
    </div>
    <p class="big-display" id="changeNow">${esc(practice.changeA)} ⇄ ${esc(practice.changeB)}</p>
    <p>${t("cycles")}：<strong id="cycleCount">${practice.cycles}</strong></p>
    <div class="controls">
      <button class="btn primary" type="button" id="changeStart">${practice.changeInt?t("pause"):t("start")}</button>
      <button class="btn" type="button" id="changeRecord">${t("recordSession")}</button>
    </div>`;
  $("#chA").addEventListener("change",e=>{practice.changeA=e.target.value;renderChange();});
  $("#chB").addEventListener("change",e=>{practice.changeB=e.target.value;renderChange();});
  $("#chBpm").addEventListener("change",e=>{practice.changeBpm=Math.max(30,Math.min(160,+e.target.value||60));});
  $("#changeStart").addEventListener("click",()=>{
    if(practice.changeInt){clearInterval(practice.changeInt);practice.changeInt=null;renderChange();return;}
    audio();practice.changeSide=0;
    const tick=()=>{
      const name=practice.changeSide%2===0?practice.changeA:practice.changeB;
      const el=$("#changeNow");if(el)el.textContent=name;
      const {root,type}=parseChordName(name);
      pluck(48+root,0,0.5);chordPcs(root,type).forEach(p=>pluck(60+p,0.03,0.25));
      if(practice.changeSide>0&&practice.changeSide%2===0){practice.cycles++;const c=$("#cycleCount");if(c)c.textContent=practice.cycles;}
      practice.changeSide++;
    };
    tick();practice.changeInt=setInterval(tick,4*60000/practice.changeBpm);renderChange();
    const btn=$("#changeStart");if(btn)btn.textContent=t("pause");
  });
  $("#changeRecord").addEventListener("click",()=>{logPractice(3);toast(t("saved"));});
}
const INTERVALS=[{s:2,zh:"大二度",hans:"大二度",en:"Major 2nd"},{s:3,zh:"小三度",hans:"小三度",en:"Minor 3rd"},
 {s:4,zh:"大三度",hans:"大三度",en:"Major 3rd"},{s:5,zh:"完全四度",hans:"完全四度",en:"Perfect 4th"},
 {s:7,zh:"完全五度",hans:"完全五度",en:"Perfect 5th"},{s:9,zh:"大六度",hans:"大六度",en:"Major 6th"},
 {s:12,zh:"八度",hans:"八度",en:"Octave"}];
function newEarQ(){
  if(practice.earMode==="interval"){
    const base=57+Math.floor(Math.random()*8);
    const ans=INTERVALS[Math.floor(Math.random()*INTERVALS.length)];
    practice.earQ={base,ans:ans.s,opts:[...INTERVALS].sort(()=>Math.random()-0.5).slice(0,4)};
    if(!practice.earQ.opts.includes(ans))practice.earQ.opts[0]=ans;
    practice.earQ.opts.sort(()=>Math.random()-0.5);
  }else{
    const root=Math.floor(Math.random()*12);
    const types=["maj","min","7","maj7"];
    const ans=types[Math.floor(Math.random()*types.length)];
    practice.earQ={root,ans,opts:types};
  }
}
function renderEar(){
  if(!practice.earQ)newEarQ();
  const q=practice.earQ;
  $("#earCard").innerHTML=`<h3>${t("earTitle")}</h3>
    <div class="seg">
      <button type="button" data-earmode="interval" class="${practice.earMode==="interval"?"active":""}">${t("earInterval")}</button>
      <button type="button" data-earmode="chord" class="${practice.earMode==="chord"?"active":""}">${t("earChord")}</button>
    </div>
    <div class="controls"><button class="btn primary" type="button" id="earPlay">${t("playQuestion")}</button></div>
    <div class="quiz-opts">${practice.earMode==="interval"
      ?q.opts.map(o=>`<button class="btn" type="button" data-ear="${o.s}">${esc(loc(o))}</button>`).join("")
      :q.opts.map(o=>`<button class="btn" type="button" data-ear="${o}">${esc(CHORD_TYPES[o].suffix||"maj")}</button>`).join("")}</div>
    <p class="feedback" id="earFb" aria-live="polite"></p>
    <p class="muted">${t("score")} ${practice.earScore}/${practice.earTotal}</p>`;
  $$("#earCard [data-earmode]").forEach(b=>b.addEventListener("click",()=>{practice.earMode=b.dataset.earmode;practice.earQ=null;renderEar();}));
  $("#earPlay").addEventListener("click",()=>{
    if(practice.earMode==="interval"){pluck(q.base,0,0.55);pluck(q.base+q.ans,0.7,0.55);}
    else chordPcs(q.root,q.ans).forEach(p=>pluck(60+p,0,0.35));
  });
  $$("#earCard [data-ear]").forEach(b=>b.addEventListener("click",()=>{
    const ok=String(q.ans)===b.dataset.ear;practice.earTotal++;
    if(ok){practice.earScore++;$("#earFb").textContent=t("correct");$("#earFb").className="feedback good";
      setTimeout(()=>{practice.earQ=null;renderEar();},900);}
    else{$("#earFb").textContent=t("tryAgain");$("#earFb").className="feedback";}
  }));
}
function newFretQ(){
  const tuning=curTuning(),s=Math.floor(Math.random()*tuning.midi.length),f=Math.floor(Math.random()*13);
  practice.fretQ={string:s,fret:f,midi:tuning.midi[s]+f};
}
function renderFretTrain(){
  if(!practice.fretQ)newFretQ();
  const q=practice.fretQ,tuning=curTuning();
  const stringName=noteName(tuning.midi[q.string]);
  $("#fretCard").innerHTML=`<h3>${t("fretTitle")} · ${esc(loc(inst()))}</h3>
    <div class="seg">
      <button type="button" data-fretmode="find" class="${practice.fretMode==="find"?"active":""}">${t("fretFind")}</button>
      <button type="button" data-fretmode="name" class="${practice.fretMode==="name"?"active":""}">${t("fretName")}</button>
    </div>
    <p class="big-display">${practice.fretMode==="find"?noteName(q.midi):stringName+" · "+q.fret+" "+t("fret")}</p>
    <p>${practice.fretMode==="find"
      ?(lang()==="en"?`Which fret on the ${stringName} string?`:`喺 ${stringName} 弦第幾品？`)
      :(lang()==="en"?"What note is this?":"呢粒係咩音？")}</p>
    <div class="quiz-opts">${practice.fretMode==="find"
      ?[q.fret,(q.fret+2)%13,(q.fret+5)%13,(q.fret+7)%13].sort((a,b)=>a-b).map(f=>`<button class="btn" type="button" data-fretans="${f}">${f} ${t("fret")}</button>`).join("")
      :[0,2,4,7].map(off=>noteName(q.midi+off)).sort().map(n=>`<button class="btn" type="button" data-fretans="${n}">${n}</button>`).join("")}</div>
    <p class="feedback" id="fretFb" aria-live="polite"></p>
    <p class="muted">${t("score")} ${practice.fretScore}</p>`;
  $$("#fretCard [data-fretmode]").forEach(b=>b.addEventListener("click",()=>{practice.fretMode=b.dataset.fretmode;practice.fretQ=null;renderFretTrain();}));
  $$("#fretCard [data-fretans]").forEach(b=>b.addEventListener("click",()=>{
    const ok=practice.fretMode==="find"?+b.dataset.fretans===q.fret:b.dataset.fretans===noteName(q.midi);
    if(ok){practice.fretScore++;pluck(q.midi,0,0.55);$("#fretFb").textContent=t("correct");$("#fretFb").className="feedback good";
      setTimeout(()=>{practice.fretQ=null;renderFretTrain();},900);}
    else{$("#fretFb").textContent=t("tryAgain");$("#fretFb").className="feedback";}
  }));
}



/* ===== v1.5.0 AI 創作（練習頁，BYOK Key 只存裝置、唔入 state/匯出） ===== */
const AI_STORE="stringpath-hk-ai-v1";
let aiIdea=null,aiBusy=false,aiStatus="";
const aiCfg={mood:"",level:"beginner",key:0,bpm:90,style:"folk",bars:4};
function loadAiSettings(){try{return JSON.parse(localStorage.getItem(AI_STORE))||{};}catch(e){return{};}}
function saveAiSettings(v){try{localStorage.setItem(AI_STORE,JSON.stringify(v));}catch(e){}}
function aiOpts(){return{mood:aiCfg.mood,instrument:inst().id,level:aiCfg.level,key:aiCfg.key,
  bpm:aiCfg.bpm,style:aiCfg.style,bars:aiCfg.bars,lang:lang()};}
function renderAi(){
  const el=$("#aiCard");if(!el)return;
  const adv=state.settings.mode==="advanced";
  const cfg=loadAiSettings();
  const provider=cfg.provider==="custom"?"custom":"agnes";
  const hasKey=!!(cfg.key&&String(cfg.key).trim());
  const ideaHtml=aiIdea?`
    <p><span class="pill">${aiIdea.source==="ai"?t("aiSourceAi"):t("aiSourceLocal")}</span>
    <strong>${esc(aiIdea.title)}</strong> · ${esc(noteName(aiIdea.key))} · ${aiIdea.bpm} BPM</p>
    <h4>${t("aiChords")}</h4>
    <div class="kv">${aiIdea.bars.map((b,i)=>`<span class="pill">${i+1} · ${esc(b.name||chordName(b.root,b.type))}</span>`).join("")}</div>
    <h4>${t("aiMelody")}</h4>
    <p class="motif-notes">${aiIdea.melody.map(n=>esc(n.note)+"·"+(n.beat+1)).join("  ")}</p>
    <h4>${t("aiBass")}</h4>
    <div class="kv">${aiIdea.bassline.map(b=>`<span class="pill">${b.bar+1} · ${esc(b.line||b.note)}</span>`).join("")}</div>
    <h4>${t("aiLyrics")}</h4>${aiIdea.lyrics.map(l=>`<p>${esc(l)}</p>`).join("")}
    <h4>${t("aiTips")}</h4><ul>${aiIdea.tips.map(x=>`<li>${esc(x)}</li>`).join("")}</ul>
    <p class="muted">${t("aiDisclaimer")}</p>
    <div class="controls">
      <button class="btn primary" type="button" id="aiPlayBtn">${t("aiPlay")} ▶</button>
      <button class="btn" type="button" id="aiStudioBtn">${t("aiToStudio")}</button>
      <button class="btn" type="button" id="aiLoopBtn">${t("aiToLoop")}</button>
      <button class="btn" type="button" id="aiSaveBtn">${t("aiSaveWork")}</button>
      <button class="btn" type="button" id="aiMidiBtn">${t("exportMidi")}</button>
    </div>`:`<p class="muted">${t("aiEmpty")}</p>`;
  el.innerHTML=`<h3>✦ ${t("aiTitle")} · ${esc(loc(inst()))}</h3><p>${t("aiHint")}</p>
    <div class="controls">
      <label>${t("aiMood")}<input type="text" id="aiMood" maxlength="120" value="${esc(aiCfg.mood)}" placeholder="${esc(t("aiMoodPh"))}"></label>
      <label>${t("aiLevel")}<select id="aiLevel">
        ${[["beginner","lvlBeginner"],["intermediate","lvlIntermediate"],["advanced","lvlAdvanced"]].map(([v,k])=>`<option value="${v}" ${v===aiCfg.level?"selected":""}>${t(k)}</option>`).join("")}</select></label>
      <label>${t("style")}<select id="aiStyle">${Object.entries(LOOP_STYLES).map(([k,v])=>`<option value="${k}" ${k===aiCfg.style?"selected":""}>${esc(loc(v))}</option>`).join("")}</select></label>
      ${adv?`<label>${t("key")}<select id="aiKey">${rootOptions(aiCfg.key)}</select></label>
      <label>${t("bpm")} <span id="aiBpmVal">${aiCfg.bpm}</span><input type="range" id="aiBpm" min="50" max="180" value="${aiCfg.bpm}" aria-label="BPM"></label>
      <label>${t("aiBars")}<select id="aiBars">${[4,8,12,16].map(n=>`<option value="${n}" ${n===aiCfg.bars?"selected":""}>${n}</option>`).join("")}</select></label>`:""}
    </div>
    <div class="controls">
      <button class="btn primary big" type="button" id="aiGenBtn" ${aiBusy?"disabled":""}>${aiBusy?t("aiGenerating"):t("aiGen")}</button>
      <button class="btn big" type="button" id="aiLocalBtn" ${aiBusy?"disabled":""}>${t("aiGenLocal")}</button>
    </div>
    <p class="muted" id="aiStatus" aria-live="polite">${esc(aiStatus)}</p>
    <div id="aiResult">${ideaHtml}</div>
    <details class="ai-settings">
      <summary>${t("aiKeyTitle")}</summary>
      <p class="muted">${hasKey?t("aiKeySaved")+" ••••••••":t("aiKeyNone")}</p>
      <div class="controls">
        <label>${t("aiProvider")}<select id="aiProvider">
          <option value="agnes" ${provider==="agnes"?"selected":""}>Agnes AI（agnes-3.0-flash）</option>
          ${adv?`<option value="custom" ${provider==="custom"?"selected":""}>${t("aiCustom")}</option>`:""}
        </select></label>
        ${adv&&provider==="custom"?`<label>${t("aiEndpoint")}<input type="url" id="aiEndpoint" value="${esc(cfg.endpoint||"")}" placeholder="https://api.example.com/v1"></label>
        <label>${t("aiModel")}<input type="text" id="aiModel" value="${esc(cfg.model||"")}" placeholder="model-name"></label>`:""}
        <label>${t("aiKey")}<input type="password" id="aiKeyInput" autocomplete="off" placeholder="${hasKey?"••••••••":""}"></label>
      </div>
      <div class="controls">
        <button class="btn" type="button" id="aiSaveKeyBtn">${t("aiSaveKey")}</button>
        <button class="btn danger" type="button" id="aiDeleteKeyBtn">${t("aiDeleteKey")}</button>
      </div>
      <p class="muted">${t("aiGuide")}</p>
    </details>`;
  const mood=$("#aiMood");mood.addEventListener("input",e=>{aiCfg.mood=e.target.value;});
  $("#aiLevel").addEventListener("change",e=>{aiCfg.level=e.target.value;});
  $("#aiStyle").addEventListener("change",e=>{aiCfg.style=e.target.value;});
  const k=$("#aiKey");if(k)k.addEventListener("change",e=>{aiCfg.key=+e.target.value;});
  const bpm=$("#aiBpm");if(bpm)bpm.addEventListener("input",e=>{aiCfg.bpm=+e.target.value;$("#aiBpmVal").textContent=aiCfg.bpm;});
  const bars=$("#aiBars");if(bars)bars.addEventListener("change",e=>{aiCfg.bars=+e.target.value;});
  $("#aiProvider").addEventListener("change",e=>{const c=loadAiSettings();c.provider=e.target.value;saveAiSettings(c);renderAi();});
  $("#aiSaveKeyBtn").addEventListener("click",()=>{
    const c=loadAiSettings();c.provider=$("#aiProvider").value;
    const ep=$("#aiEndpoint"),md=$("#aiModel");
    if(ep)c.endpoint=ep.value.trim();if(md)c.model=md.value.trim();
    const v=$("#aiKeyInput").value.trim();if(v)c.key=v;
    saveAiSettings(c);aiStatus=t("aiKeyOk");renderAi();toast(t("aiKeyOk"));});
  $("#aiDeleteKeyBtn").addEventListener("click",()=>{
    const c=loadAiSettings();delete c.key;saveAiSettings(c);
    aiStatus=t("aiKeyDeleted");renderAi();toast(t("aiKeyDeleted"));});
  $("#aiLocalBtn").addEventListener("click",()=>{
    aiIdea=localGenerateIdea(aiOpts());aiStatus=t("aiSourceLocal");renderAi();});
  $("#aiGenBtn").addEventListener("click",generateAiIdea);
  const play=$("#aiPlayBtn");if(play)play.addEventListener("click",playAiIdea);
  const toStudio=$("#aiStudioBtn");if(toStudio)toStudio.addEventListener("click",()=>{
    saveAiAsWork();renderStudio();
    const sc=$("#studioCard");if(sc)sc.scrollIntoView({behavior:"smooth"});});
  const saveBtn=$("#aiSaveBtn");if(saveBtn)saveBtn.addEventListener("click",()=>{
    saveAiAsWork();renderStudio();toast(t("aiSavedWork"));});
  const toLoop=$("#aiLoopBtn");if(toLoop)toLoop.addEventListener("click",()=>{
    loopCfg.customBars=aiIdea.bars.map((b,i)=>({...b,roman:String(i+1),name:b.name||chordName(b.root,b.type)}));
    loopCfg.key=aiIdea.key;loopCfg.bpm=aiIdea.bpm;loopCfg.style=aiIdea.style;loopCfg.beats=4;
    renderLoop();toast(t("aiAppliedLoop"));
    const lc=$("#loopCard");if(lc)lc.scrollIntoView({behavior:"smooth"});});
  const midi=$("#aiMidiBtn");if(midi)midi.addEventListener("click",()=>{
    downloadBytes(safeFileName(aiIdea.title||"stringpath-ai","stringpath-ai")+".mid",workToMidi(ideaToWork(aiIdea)));
    toast(t("recMidiSaved"));});
}
function saveAiAsWork(){
  ensureWorks();const w=ideaToWork(aiIdea);
  state.works.push(w);state.activeWorkId=w.id;save();return w;
}
function playAiIdea(){
  if(!aiIdea)return;audio();
  if(loopPlayer.playing&&loopPlayer.cfg&&loopPlayer.cfg.source==="ai"){stopLoopPlayer();return;}
  const bars=aiIdea.bars.map((b,i)=>({...b,roman:String(i+1),name:b.name||chordName(b.root,b.type)}));
  startLoopPlayer({source:"ai",bars,bpm:aiIdea.bpm,beatsPerBar:4,styleKey:aiIdea.style,
    countIn:false,mute2:false,loops:1,tracks:loopCfg.tracks,onBar:()=>{},onStop:()=>{}});
  const spb=60/aiIdea.bpm;
  aiIdea.melody.forEach(n=>pluck(n.midi,0.08+n.beat*spb,0.5,Math.max(0.4,n.dur*spb*1.6)));
}
async function generateAiIdea(){
  const cfg=loadAiSettings();
  const key=cfg.key&&String(cfg.key).trim();
  if(!key){aiIdea=localGenerateIdea(aiOpts());aiStatus=t("aiKeyNone")+" · "+t("aiSourceLocal");renderAi();return;}
  const provider=cfg.provider==="custom"?"custom":"agnes";
  const endpoint=(provider==="agnes"?AI_PROVIDERS.agnes.endpoint:(cfg.endpoint||"")).replace(/\/+$/,"");
  const model=provider==="agnes"?AI_PROVIDERS.agnes.model:(cfg.model||"");
  if(!endpoint||!model){aiIdea=localGenerateIdea(aiOpts());aiStatus=t("aiFail");renderAi();return;}
  let host=endpoint;try{host=new URL(endpoint).host;}catch(e){}
  if(!confirm(t("aiPrivacy")(host)))return;
  aiBusy=true;aiStatus=t("aiGenerating");renderAi();
  const url=endpoint.endsWith("/chat/completions")?endpoint:endpoint+"/chat/completions";
  const prompt=buildAiPrompt(aiOpts());
  const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),45000);
  try{
    const res=await fetch(url,{method:"POST",signal:ctrl.signal,
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},
      body:JSON.stringify({model,messages:[{role:"system",content:prompt.system},
        {role:"user",content:prompt.user}],temperature:0.8,max_tokens:1400})});
    if(!res.ok)throw new Error("http "+res.status);
    const data=await res.json();
    const content=data&&data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content;
    const parsed=extractAiJson(content||"");
    if(!parsed)throw new Error("bad json");
    aiIdea=sanitizeAiIdea(parsed,aiOpts());
    aiStatus=aiIdea.corrected&&aiIdea.corrected.length?t("aiCorrected"):t("aiSourceAi");
  }catch(e){
    aiIdea=localGenerateIdea(aiOpts());aiStatus=t("aiFail");
  }finally{clearTimeout(timer);aiBusy=false;renderAi();}
}

/* ===== v1.2.0 伴奏 Loop（練習頁） ===== */
const loopCfg={customBars:null,key:0,template:"pop",bpm:90,beats:4,style:"folk",countIn:true,mute2:false,loops:0,
  tracks:{drums:{on:true,vol:0.8},bass:{on:true,vol:0.8},chord:{on:true,vol:0.7}}};
function loopPlaying(){return loopPlayer.playing&&loopPlayer.cfg&&loopPlayer.cfg.source==="loop";}
function renderLoop(){
  const el=$("#loopCard");if(!el)return;
  const adv=state.settings.mode==="advanced";
  const chords=loopCfg.customBars||loopChords(loopCfg.key,loopCfg.template);
  const sug=suggestedScale(loopCfg.key,loopCfg.template);
  const trackRow=(id,label)=>`<div class="track-row">
      <label class="switch"><input type="checkbox" data-track="${id}" ${loopCfg.tracks[id].on?"checked":""}>${label}</label>
      <label class="vol-label">${t("volume")}<input type="range" min="0" max="100" value="${Math.round(loopCfg.tracks[id].vol*100)}" data-vol="${id}" aria-label="${label} ${t("volume")}"></label>
    </div>`;
  el.innerHTML=`<h3>${t("loopTitle")} · ${esc(loc(inst()))}</h3><p>${t("loopHint")}</p>
    <div class="controls">
      <label>${t("template")}<select id="loopTemplate">${Object.entries(LOOP_TEMPLATES).map(([k,v])=>`<option value="${k}" ${k===loopCfg.template?"selected":""}>${esc(loc(v))}</option>`).join("")}</select></label>
      <label>${t("key")}<select id="loopKey">${rootOptions(loopCfg.key)}</select></label>
      <label>${t("style")}<select id="loopStyle">${Object.entries(LOOP_STYLES).map(([k,v])=>`<option value="${k}" ${k===loopCfg.style?"selected":""}>${esc(loc(v))}</option>`).join("")}</select></label>
      <label>${t("bpm")} <span id="loopBpmVal">${loopCfg.bpm}</span><input type="range" id="loopBpm" min="50" max="180" value="${loopCfg.bpm}" aria-label="BPM"></label>
      ${adv?`<label>${t("beats")}<select id="loopBeats">${[4,3].map(b=>`<option value="${b}" ${b===loopCfg.beats?"selected":""}>${b}/4</option>`).join("")}</select></label>
      <label>${t("loops")}<select id="loopLoops">${[0,1,2,4].map(n=>`<option value="${n}" ${n===loopCfg.loops?"selected":""}>${n===0?t("loopForever"):n}</option>`).join("")}</select></label>`:""}
    </div>
    <div class="kv" id="loopChords">${chords.map((c,i)=>`<span class="pill" data-loopbar="${i}">${c.roman} · ${esc(c.name)}</span>`).join("")}</div>
    <p class="loop-now" aria-live="polite"><span class="muted">${t("nowChord")}</span>
      <strong class="big-display" id="loopNow">—</strong>
      <span class="muted">${t("nextChord")} <strong id="loopNext">—</strong></span></p>
    <p class="muted">${t("suggestedScale")}：<strong>${esc(noteName(sug.root))} ${esc(loc(SCALES[sug.scale]))}</strong>
      （${scalePcs(sug.root,sug.scale).map(p=>noteName(p)).join(" · ")}）</p>
    ${adv?`<div class="track-mixer">${trackRow("drums",t("drums"))}${trackRow("bass",t("bassTrack"))}${trackRow("chord",t("chordTrack"))}</div>
    <label class="switch"><input type="checkbox" id="loopCountIn" ${loopCfg.countIn?"checked":""}>${t("countIn")}</label>
    <label class="switch"><input type="checkbox" id="loopMute2" ${loopCfg.mute2?"checked":""}>${t("muteBars")}</label>
    <div class="controls"><button class="btn" type="button" id="loopMuteMine">${t("muteMine")}</button></div>`
    :`<p class="muted">${t("generalLoopHint")}</p>`}
    <div class="controls">
      <button class="btn primary big" type="button" id="loopPlayBtn">${loopPlaying()?t("stopAll")+" ■":t("play")+" ▶"}</button>
      <button class="btn" type="button" id="loopMidiBtn">${t("exportMidi")}</button>
    </div>`;
  const restart=()=>{if(loopPlaying())stopLoopPlayer();renderLoop();};
  $("#loopTemplate").addEventListener("change",e=>{loopCfg.template=e.target.value;loopCfg.customBars=null;restart();});
  $("#loopKey").addEventListener("change",e=>{loopCfg.key=+e.target.value;loopCfg.customBars=null;restart();});
  $("#loopStyle").addEventListener("change",e=>{loopCfg.style=e.target.value;restart();});
  $("#loopBpm").addEventListener("input",e=>{loopCfg.bpm=+e.target.value;$("#loopBpmVal").textContent=loopCfg.bpm;
    if(loopPlayer.cfg)loopPlayer.cfg.bpm=loopCfg.bpm;});
  const lb=$("#loopBeats");if(lb)lb.addEventListener("change",e=>{loopCfg.beats=+e.target.value;restart();});
  const ll=$("#loopLoops");if(ll)ll.addEventListener("change",e=>{loopCfg.loops=+e.target.value;});
  const ci=$("#loopCountIn");if(ci)ci.addEventListener("change",e=>{loopCfg.countIn=e.target.checked;});
  const m2=$("#loopMute2");if(m2)m2.addEventListener("change",e=>{loopCfg.mute2=e.target.checked;
    if(loopPlayer.cfg)loopPlayer.cfg.mute2=loopCfg.mute2;});
  $$("#loopCard [data-track]").forEach(c=>c.addEventListener("change",e=>{loopCfg.tracks[e.target.dataset.track].on=e.target.checked;}));
  $$("#loopCard [data-vol]").forEach(r=>r.addEventListener("input",e=>{loopCfg.tracks[e.target.dataset.vol].vol=+e.target.value/100;}));
  const mm=$("#loopMuteMine");if(mm)mm.addEventListener("click",()=>{
    if(inst().id==="bass"){loopCfg.tracks.bass.on=false;loopCfg.tracks.chord.on=true;}
    else{loopCfg.tracks.chord.on=false;loopCfg.tracks.bass.on=true;}
    renderLoop();toast(t("muteMine"));});
  $("#loopMidiBtn").addEventListener("click",()=>{
    downloadBytes(safeFileName("stringpath-loop-"+loopCfg.template,"stringpath-loop")+".mid",
      loopCfg.customBars?buildMidi({title:"StringPath AI loop",bpm:loopCfg.bpm,beats:loopCfg.beats,
        tracks:barsToMidiTracks(loopCfg.customBars,loopCfg.style)})
        :loopToMidi(loopCfg.key,loopCfg.template,loopCfg.bpm,loopCfg.beats,loopCfg.style));
    toast(t("recMidiSaved"));});
  $("#loopPlayBtn").addEventListener("click",()=>{
    if(loopPlaying()){stopLoopPlayer();renderLoop();return;}
    audio();
    startLoopPlayer({source:"loop",bars:loopCfg.customBars||loopChords(loopCfg.key,loopCfg.template),
      bpm:loopCfg.bpm,beatsPerBar:loopCfg.beats,styleKey:loopCfg.style,
      countIn:loopCfg.countIn,mute2:loopCfg.mute2,loops:loopCfg.loops,tracks:loopCfg.tracks,
      onBar:info=>{
        const now=$("#loopNow"),next=$("#loopNext");if(!now)return;
        if(info.countIn!==undefined){now.textContent=t("countingIn")+" "+(info.countIn+1);return;}
        now.textContent=info.silent?t("silentBar"):info.bar.name;
        if(next)next.textContent=info.next.name;
        $$("#loopChords .pill").forEach((p,i)=>p.classList.toggle("playing",i===info.barIdx));
      },
      onStop:()=>{const b=$("#loopPlayBtn");if(b)b.textContent=t("play")+" ▶";
        $$("#loopChords .pill").forEach(p=>p.classList.remove("playing"));}});
    renderLoop();
  });
}

/* ===== v1.2.0 創作台（練習頁） ===== */
let tabSel={s:0,i:0},tabSources=[],motifDraft=[];
function stopTabPlayer(){tabSources.forEach(o=>{try{o.stop();}catch(e){}});tabSources=[];}
function ensureWorks(){
  if(!Array.isArray(state.works))state.works=[];
  state.works=state.works.map(validateWork).filter(Boolean);
  if(!state.works.length){const w=defaultWork(inst().id);state.works=[w];state.activeWorkId=w.id;save();}
  if(!state.works.some(w=>w.id===state.activeWorkId))state.activeWorkId=state.works[0].id;
}
function activeWork(){ensureWorks();return state.works.find(w=>w.id===state.activeWorkId);}
function saveWork(w){w.updatedAt=Date.now();save();}
function downloadText(name,text,type){
  const blob=new Blob([text],{type:type||"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
async function copyText(text){
  try{await navigator.clipboard.writeText(text);toast(t("copied"));}
  catch(e){
    const ta=document.createElement("textarea");ta.value=text;document.body.appendChild(ta);
    ta.select();let ok=false;try{ok=document.execCommand("copy");}catch(err){}
    ta.remove();toast(ok?t("copied"):t("copyFail"));
  }
}
function studioPlaying(){return loopPlayer.playing&&loopPlayer.cfg&&loopPlayer.cfg.source==="studio";}
function renderStudio(){
  const el=$("#studioCard");if(!el)return;
  const adv=state.settings.mode==="advanced";
  const w=activeWork();
  const tuning=TUNINGS[INSTRUMENTS[w.instrument].defaultTuning];
  const flat=FLAT_KEYS.has(w.key);
  const barName=b=>chordName(b.root,b.type,flat);
  const tabSystems=[];
  for(let start=0;start<w.tab.steps;start+=16){
    let rows="";
    for(let s=tuning.midi.length-1;s>=0;s--){
      rows+=`<div class="tab-row"><span class="tab-string">${noteName(tuning.midi[s])}</span>`;
      for(let i=start;i<Math.min(start+16,w.tab.steps);i++){
        const v=w.tab.cells[s][i];
        rows+=`<button type="button" class="tab-cell ${tabSel.s===s&&tabSel.i===i?"sel":""} ${v!==null?"filled":""}"
          data-tab="${s},${i}" aria-label="${noteName(tuning.midi[s])} ${i+1}">${v===null?"·":v}</button>`;
      }
      rows+="</div>";
    }
    tabSystems.push(`<div class="tab-system">${rows}</div>`);
  }
  el.innerHTML=`<h3>${t("studioTitle")} · ${esc(loc(INSTRUMENTS[w.instrument]))}</h3><p>${t("studioHint")}</p>
    ${adv?"":`<p class="muted">${t("advHint")}</p>`}
    <div class="controls">
      <label>${t("myWorks")}<select id="workSel">${state.works.map(x=>
        `<option value="${esc(x.id)}" ${x.id===w.id?"selected":""}>${esc(x.title||t("untitled"))} · ${esc(loc(INSTRUMENTS[x.instrument]))}</option>`).join("")}</select></label>
      <button class="btn" type="button" id="workNew">${t("newWork")}</button>
      ${adv?`<button class="btn" type="button" id="workDup">${t("duplicateWork")}</button>
      <button class="btn danger" type="button" id="workDelete">${t("deleteWork")}</button>`:""}
    </div>
    <div class="controls">
      <label class="grow">${t("workTitle")}<input type="text" id="workTitle" value="${esc(w.title)}" placeholder="${t("untitled")}" maxlength="80"></label>
      <label>${t("key")}<select id="workKey">${rootOptions(w.key)}</select></label>
      <label>${t("bpm")}<input type="number" id="workBpm" min="40" max="208" value="${w.bpm}"></label>
      ${adv?`<label>${t("style")}<select id="workStyle">${Object.entries(LOOP_STYLES).map(([k,v])=>`<option value="${k}" ${k===w.style?"selected":""}>${esc(loc(v))}</option>`).join("")}</select></label>
      <label>${t("beats")}<select id="workBeats">${[4,3].map(b=>`<option value="${b}" ${b===w.beats?"selected":""}>${b}/4</option>`).join("")}</select></label>
      <button class="btn small" type="button" id="workTrDown">${t("transposeDown")}</button>
      <button class="btn small" type="button" id="workTrUp">${t("transposeUp")}</button>`:""}
    </div>
    <div class="kv" id="workBars">${w.bars.map((b,i)=>`<span class="pill" data-workbar="${i}">${i+1}. ${esc(barName(b))}${b.beats!==w.beats?" ("+b.beats+")":""}</span>`).join("")}</div>
    ${adv?`<div class="bar-editor">${w.bars.map((b,i)=>`<div class="bar-row">
        <strong>${t("barWord")} ${i+1}</strong>
        <select data-barroot="${i}" aria-label="${t("root")}">${rootOptions(b.root)}</select>
        <select data-bartype="${i}" aria-label="${t("chordType")}">${Object.entries(CHORD_TYPES).map(([k,v])=>`<option value="${k}" ${k===b.type?"selected":""}>${esc(v.suffix||"maj")}</option>`).join("")}</select>
        <label>${t("barBeats")}<select data-barbeats="${i}">${[1,2,3,4,6,8].map(n=>`<option ${n===b.beats?"selected":""}>${n}</option>`).join("")}</select></label>
        <button class="btn small" type="button" data-barcopy="${i}">${t("copyBar")}</button>
        <button class="btn small" type="button" data-barleft="${i}" ${i===0?"disabled":""}>${t("moveLeft")}</button>
        <button class="btn small" type="button" data-barright="${i}" ${i===w.bars.length-1?"disabled":""}>${t("moveRight")}</button>
        <button class="btn small danger" type="button" data-bardel="${i}" ${w.bars.length<=1?"disabled":""}>${t("deleteBar")}</button>
      </div>`).join("")}</div>`:""}
    <div class="controls">
      <label>${t("root")}<select id="addBarRoot">${rootOptions(0)}</select></label>
      <label>${t("chordType")}<select id="addBarType">${Object.entries(CHORD_TYPES).map(([k,v])=>`<option value="${k}">${esc(v.suffix||"maj")}</option>`).join("")}</select></label>
      <button class="btn" type="button" id="addBarBtn">${t("addBar")}</button>
      <button class="btn primary big" type="button" id="workPlayBtn">${studioPlaying()?t("stopAll")+" ■":t("playWork")+" ▶"}</button>
    </div>
    <label class="notes-label">${t("notes")}<textarea id="workNotes" rows="3" placeholder="${t("notesPh")}">${esc(w.notes)}</textarea></label>
    ${adv?`<h4>${t("tabEditor")} · ${esc(loc(tuning))}</h4><p class="muted">${t("tabHint")}</p>
    <div class="tab-wrap">${tabSystems.join("")}</div>
    <div class="fret-pad" role="group" aria-label="fret">
      ${Array.from({length:16},(_,f)=>`<button type="button" class="btn small" data-fretpad="${f}">${f}</button>`).join("")}
      <button type="button" class="btn small danger" id="tabClear">${t("clearCell")}</button>
    </div>
    <div class="controls">
      <button class="btn" type="button" id="tabAddSteps">${t("addSteps")}</button>
      <button class="btn primary" type="button" id="tabPlay">${t("playTab")}</button>
      <button class="btn" type="button" id="tabCopy">${t("exportTab")}</button>
    </div>
    <h4>${t("motifTitle")}</h4><p class="muted">${t("motifHint")}</p>
    <p class="motif-notes" id="motifNotes">${motifDraft.length
      ?[0,1,2,3].map(bar=>motifDraft.filter(m=>m.bar===bar).map(m=>noteName(m.midi)).join(" ")||"—").join(" | ")
      :t("motifEmpty")}</p>
    <div class="controls">
      <button class="btn" type="button" id="motifGen">${t("motifGen")}</button>
      <button class="btn" type="button" id="motifPlay" ${motifDraft.length?"":"disabled"}>${t("play")}</button>
      <button class="btn" type="button" id="motifSave" ${motifDraft.length?"":"disabled"}>${t("motifSave")}</button>
    </div>`:""}
    <div class="controls no-print">
      <button class="btn" type="button" id="workExport">${t("exportWork")}</button>
      <label class="btn" for="workImportFile" style="display:inline-flex;align-items:center">${t("importWork")}</label>
      <input type="file" id="workImportFile" accept="application/json" class="sr">
      <button class="btn" type="button" id="workCopyChart">${t("copyChart")}</button>
      <button class="btn" type="button" id="workPrint">${t("printChart")}</button>
      <button class="btn" type="button" id="workMidi">${t("exportMidi")}</button>
    </div>
    <p class="muted">${t("workSaved")}</p>
    <div class="print-chart" aria-hidden="true"><h2>${esc(w.title||t("untitled"))}</h2>
      <p>${esc(loc(INSTRUMENTS[w.instrument]))} · ${noteName(w.key,flat)} · ${w.bpm} BPM · ${w.beats}/4</p>
      <p class="print-bars">${w.bars.map(b=>"| "+esc(barName(b))+" ").join("")}|</p>
      ${w.notes?`<p>${esc(w.notes)}</p>`:""}
      <pre>${esc(tabToText(w))}</pre>
    </div>`;
  /* 事件 */
  $("#workSel").addEventListener("change",e=>{state.activeWorkId=e.target.value;tabSel={s:0,i:0};motifDraft=[];save();renderStudio();});
  $("#workNew").addEventListener("click",()=>{
    const nw=defaultWork(inst().id);state.works.push(nw);state.activeWorkId=nw.id;tabSel={s:0,i:0};motifDraft=[];save();renderStudio();});
  const wd=$("#workDup");if(wd)wd.addEventListener("click",()=>{
    const copy=validateWork(JSON.parse(JSON.stringify(w)));
    copy.id="w"+Date.now().toString(36);copy.title=(w.title||t("untitled"))+" 2";
    state.works.push(copy);state.activeWorkId=copy.id;save();renderStudio();});
  const wdel=$("#workDelete");if(wdel)wdel.addEventListener("click",()=>{
    if(!confirm(t("deleteConfirm")))return;
    state.works=state.works.filter(x=>x.id!==w.id);
    if(!state.works.length)state.works=[defaultWork(inst().id)];
    state.activeWorkId=state.works[0].id;save();renderStudio();});
  $("#workTitle").addEventListener("input",e=>{w.title=e.target.value;saveWork(w);});
  $("#workTitle").addEventListener("change",()=>renderStudio());
  $("#workKey").addEventListener("change",e=>{w.key=+e.target.value;saveWork(w);renderStudio();});
  $("#workBpm").addEventListener("change",e=>{w.bpm=Math.max(40,Math.min(208,+e.target.value||90));saveWork(w);renderStudio();});
  const ws=$("#workStyle");if(ws)ws.addEventListener("change",e=>{w.style=e.target.value;saveWork(w);});
  const wb=$("#workBeats");if(wb)wb.addEventListener("change",e=>{w.beats=+e.target.value;saveWork(w);renderStudio();});
  const tr=semis=>{w.bars=transposeBars(w.bars,semis);w.key=pc(w.key+semis);saveWork(w);renderStudio();};
  const td=$("#workTrDown");if(td)td.addEventListener("click",()=>tr(-1));
  const tu=$("#workTrUp");if(tu)tu.addEventListener("click",()=>tr(1));
  $$("#studioCard [data-barroot]").forEach(s=>s.addEventListener("change",e=>{w.bars[+e.target.dataset.barroot].root=+e.target.value;saveWork(w);renderStudio();}));
  $$("#studioCard [data-bartype]").forEach(s=>s.addEventListener("change",e=>{w.bars[+e.target.dataset.bartype].type=e.target.value;saveWork(w);renderStudio();}));
  $$("#studioCard [data-barbeats]").forEach(s=>s.addEventListener("change",e=>{w.bars[+e.target.dataset.barbeats].beats=+e.target.value;saveWork(w);renderStudio();}));
  $$("#studioCard [data-barcopy]").forEach(b=>b.addEventListener("click",()=>{
    const i=+b.dataset.barcopy;w.bars.splice(i+1,0,{...w.bars[i]});saveWork(w);renderStudio();}));
  $$("#studioCard [data-barleft]").forEach(b=>b.addEventListener("click",()=>{
    const i=+b.dataset.barleft;[w.bars[i-1],w.bars[i]]=[w.bars[i],w.bars[i-1]];saveWork(w);renderStudio();}));
  $$("#studioCard [data-barright]").forEach(b=>b.addEventListener("click",()=>{
    const i=+b.dataset.barright;[w.bars[i+1],w.bars[i]]=[w.bars[i],w.bars[i+1]];saveWork(w);renderStudio();}));
  $$("#studioCard [data-bardel]").forEach(b=>b.addEventListener("click",()=>{
    w.bars.splice(+b.dataset.bardel,1);saveWork(w);renderStudio();}));
  $("#addBarBtn").addEventListener("click",()=>{
    if(w.bars.length>=64)return;
    w.bars.push({root:+$("#addBarRoot").value,type:$("#addBarType").value,beats:w.beats});
    saveWork(w);renderStudio();});
  $("#workPlayBtn").addEventListener("click",()=>{
    if(studioPlaying()){stopLoopPlayer();renderStudio();return;}
    audio();
    startLoopPlayer({source:"studio",
      bars:w.bars.map(b=>({...b,name:barName(b)})),
      bpm:w.bpm,beatsPerBar:w.beats,styleKey:w.style,countIn:false,mute2:false,loops:0,
      tracks:loopCfg.tracks,
      onBar:info=>{$$("#workBars .pill").forEach((p,i)=>p.classList.toggle("playing",i===info.barIdx));},
      onStop:()=>{const b=$("#workPlayBtn");if(b)b.textContent=t("playWork")+" ▶";
        $$("#workBars .pill").forEach(p=>p.classList.remove("playing"));}});
    renderStudio();
  });
  $("#workNotes").addEventListener("input",e=>{w.notes=e.target.value;saveWork(w);});
  $$("#studioCard [data-tab]").forEach(c=>c.addEventListener("click",()=>{
    const[s,i]=c.dataset.tab.split(",").map(Number);tabSel={s,i};renderStudio();}));
  $$("#studioCard [data-fretpad]").forEach(b=>b.addEventListener("click",()=>{
    w.tab.cells[tabSel.s][tabSel.i]=+b.dataset.fretpad;
    tabSel.i=Math.min(w.tab.steps-1,tabSel.i+1);saveWork(w);renderStudio();}));
  const tc=$("#tabClear");if(tc)tc.addEventListener("click",()=>{
    w.tab.cells[tabSel.s][tabSel.i]=null;saveWork(w);renderStudio();});
  const tas=$("#tabAddSteps");if(tas)tas.addEventListener("click",()=>{
    if(w.tab.steps>=128)return;
    w.tab.cells.forEach(row=>row.push(...Array(16).fill(null)));
    w.tab.steps+=16;saveWork(w);renderStudio();});
  const tp=$("#tabPlay");if(tp)tp.addEventListener("click",()=>{
    stopTabPlayer();const ac=audio(),stepDur=60/w.bpm/2;
    for(let i=0;i<w.tab.steps;i++)for(let s=0;s<tuning.midi.length;s++){
      const midi=tabMidi(tuning.midi,s,w.tab.cells[s][i]);
      if(midi!==null)tabSources.push(...pluckAt(midi,ac.currentTime+0.05+i*stepDur,0.55,stepDur*1.8,ac.destination));
    }
    toast(t("playTab"));});
  const tcopy=$("#tabCopy");if(tcopy)tcopy.addEventListener("click",()=>copyText(tabToText(w)));
  const mg=$("#motifGen");if(mg)mg.addEventListener("click",()=>{
    const sug=suggestedScale(w.key,"pop");
    motifDraft=generateMotif(w.key,sug.scale);renderStudio();});
  const mp=$("#motifPlay");if(mp)mp.addEventListener("click",()=>{
    stopTabPlayer();const ac=audio(),stepDur=60/w.bpm/2;
    motifDraft.forEach(m=>tabSources.push(...pluckAt(m.midi,ac.currentTime+0.05+(m.bar*8+m.step)*stepDur,0.55,stepDur*1.8,ac.destination)));});
  const ms=$("#motifSave");if(ms)ms.addEventListener("click",()=>{
    w.motif=motifDraft;
    w.tab=motifToTab(motifDraft,tuning.midi);
    const line=[0,1,2,3].map(bar=>motifDraft.filter(m=>m.bar===bar).map(m=>noteName(m.midi)).join(" ")||"—").join(" | ");
    w.notes=(w.notes?w.notes+"\n":"")+"🎵 "+line;
    saveWork(w);renderStudio();toast(t("saved"));});
  $("#workExport").addEventListener("click",()=>{
    downloadText((w.title||"stringpath-work").replace(/[^\w\- ]/g,"")+".json",
      JSON.stringify({app:"StringPath HK",version:"1.4.0",works:[w]},null,2));toast(t("saved"));});
  $("#workImportFile").addEventListener("change",async e=>{
    const f=e.target.files[0];if(!f)return;
    try{
      const works=parseWorksImport(JSON.parse(await f.text()));
      if(!works)throw new Error("bad");
      works.forEach(x=>{x.id="w"+Date.now().toString(36)+Math.floor(Math.random()*1e6);state.works.push(x);});
      state.activeWorkId=works[0].id;save();renderStudio();toast(t("importWorkOk"));
    }catch(err){toast(t("importBad"));}
  });
  $("#workCopyChart").addEventListener("click",()=>copyText(chordChartText(w)));
  $("#workPrint").addEventListener("click",()=>window.print());
  $("#workMidi").addEventListener("click",()=>{
    downloadBytes(safeFileName(w.title,"stringpath-work")+".mid",workToMidi(w));
    toast(t("recMidiSaved"));});
}
window.__sp={loopPlayer,loopCfg,getState:()=>state};


/* ===== v1.4.1 錄音慢速扒譜（練習頁） ===== */
const rec={blob:null,url:null,name:"",buffer:null,duration:0,a:null,b:null,rate:1,
  notes:[],status:"",recording:false,mediaRecorder:null,stream:null,chunks:[],
  startTs:0,timer:null,metroOn:false,metroBpm:80,metroTimer:null,metroNext:0,saved:[],savedLoaded:false};
const recAudio=new Audio();
recAudio.preload="metadata";
function fmtTime(s){s=Math.max(0,s||0);const m=Math.floor(s/60),ss=Math.floor(s%60);
  return m+":"+String(ss).padStart(2,"0")+"."+Math.floor((s%1)*10);}
function downloadBytes(name,bytes,type){
  const blob=new Blob([bytes],{type:type||"audio/midi"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
/* IndexedDB：錄音只存裝置，唔入 localStorage */
function recDb(){
  return new Promise((resolve,reject)=>{
    if(!window.indexedDB)return reject(new Error("no idb"));
    const req=indexedDB.open("stringpath-hk-recordings",1);
    req.onupgradeneeded=()=>{req.result.createObjectStore("recordings",{keyPath:"id"});};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function recDbOp(mode,fn){
  const db=await recDb();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("recordings",mode);
    const store=tx.objectStore("recordings");
    const req=fn(store);
    tx.oncomplete=()=>{db.close();resolve(req?req.result:undefined);};
    tx.onerror=()=>{db.close();reject(tx.error);};
    tx.onabort=()=>{db.close();reject(tx.error||new Error("abort"));};
  });
}
async function refreshSavedRecordings(){
  try{
    const all=await recDbOp("readonly",s=>s.getAll());
    rec.saved=(all||[]).sort((x,y)=>y.createdAt-x.createdAt)
      .map(r=>({id:r.id,title:r.title,createdAt:r.createdAt,duration:r.duration,size:r.blob?r.blob.size:0}));
  }catch(e){rec.saved=[];}
  rec.savedLoaded=true;
}
async function saveRecordingLocal(){
  if(!rec.blob)return;
  const item={id:"r"+Date.now().toString(36)+Math.floor(Math.random()*1e6),
    title:rec.name||("Recording "+new Date().toLocaleString()),
    createdAt:Date.now(),duration:rec.duration,blob:rec.blob};
  await recDbOp("readwrite",s=>s.put(item));
  /* 只保留最近 20 段 */
  const all=await recDbOp("readonly",s=>s.getAll());
  const sorted=(all||[]).sort((x,y)=>y.createdAt-x.createdAt);
  for(const old of sorted.slice(20))await recDbOp("readwrite",s=>s.delete(old.id));
  await refreshSavedRecordings();
}
function drawWaveform(){
  const cv=$("#recWave");if(!cv||!rec.buffer)return;
  const dpr=window.devicePixelRatio||1;
  const w=cv.clientWidth||320,h=90;
  cv.width=w*dpr;cv.height=h*dpr;
  const ctx=cv.getContext("2d");ctx.scale(dpr,dpr);
  const data=rec.buffer.getChannelData(0);
  const peaks=Math.floor(w/3);
  const block=Math.floor(data.length/peaks)||1;
  ctx.fillStyle=getComputedStyle(document.body).getPropertyValue("--teal")||"#0e4f4a";
  for(let i=0;i<peaks;i++){
    let max=0;
    for(let j=0;j<block;j+=Math.max(1,Math.floor(block/64))){
      const v=Math.abs(data[i*block+j]||0);if(v>max)max=v;
    }
    const bh=Math.max(2,max*(h-8));
    ctx.fillRect(i*3,(h-bh)/2,2,bh);
  }
  /* A-B 區間標示 */
  if(rec.duration>0&&(rec.a!==null||rec.b!==null)){
    ctx.fillStyle="rgba(217,144,47,.35)";
    const x1=(rec.a||0)/rec.duration*w,x2=(rec.b===null?rec.duration:rec.b)/rec.duration*w;
    ctx.fillRect(x1,0,Math.max(2,x2-x1),h);
  }
  /* 播放位置 */
  if(rec.duration>0){
    ctx.fillStyle="#b3261e";
    ctx.fillRect(recAudio.currentTime/rec.duration*w-1,0,2,h);
  }
}
async function loadAudioBlob(blob,name){
  stopRecMetro();
  recAudio.pause();
  if(rec.url)URL.revokeObjectURL(rec.url);
  rec.blob=blob;rec.name=name||"";rec.notes=[];rec.a=null;rec.b=null;rec.buffer=null;
  rec.url=URL.createObjectURL(blob);
  recAudio.src=rec.url;
  recAudio.playbackRate=rec.rate;
  if("preservesPitch" in recAudio)recAudio.preservesPitch=true;
  if("webkitPreservesPitch" in recAudio)recAudio.webkitPreservesPitch=true;
  try{
    const ab=await blob.arrayBuffer();
    rec.buffer=await audio().decodeAudioData(ab);
    rec.duration=rec.buffer.duration;
    rec.status="";
  }catch(e){
    rec.buffer=null;rec.duration=0;rec.status=t("recDecodeFail");
  }
  renderRecord();
}
function stopRecMetro(){
  if(rec.metroTimer){clearInterval(rec.metroTimer);rec.metroTimer=null;}
}
function startRecMetro(){
  stopRecMetro();
  if(!rec.metroOn)return;
  audio();
  rec.metroNext=audio().currentTime+0.05;
  let beat=0;
  rec.metroTimer=setInterval(()=>{
    if(recAudio.paused){stopRecMetro();return;}
    const spb=60/Math.max(30,Math.min(240,rec.metroBpm||80));
    while(rec.metroNext<audio().currentTime+0.15){
      click(Math.max(0,rec.metroNext-audio().currentTime),beat%4===0);
      rec.metroNext+=spb;beat++;
    }
  },25);
}
recAudio.addEventListener("timeupdate",()=>{
  const pos=$("#recPos"),lab=$("#recTime");
  if(pos&&document.activeElement!==pos)pos.value=recAudio.currentTime;
  if(lab)lab.textContent=fmtTime(recAudio.currentTime)+" / "+fmtTime(rec.duration||recAudio.duration||0);
  if(rec.a!==null&&rec.b!==null&&recAudio.currentTime>=rec.b){
    recAudio.currentTime=rec.a;
  }
  drawWaveform();
});
recAudio.addEventListener("ended",()=>{stopRecMetro();renderRecord();});
recAudio.addEventListener("loadedmetadata",()=>{
  if(!rec.duration&&isFinite(recAudio.duration))rec.duration=recAudio.duration;
  const pos=$("#recPos");if(pos)pos.max=rec.duration||0;
});
function renderRecord(){
  const el=$("#recordCard");if(!el)return;
  const adv=state.settings.mode==="advanced";
  const hasAudio=!!rec.blob;
  const playing=!recAudio.paused&&hasAudio;
  const pitchKeep=("preservesPitch" in recAudio)||("webkitPreservesPitch" in recAudio);
  el.innerHTML=`<h3>${t("recTitle")} · ${esc(loc(inst()))}</h3><p>${t("recHint")}</p>
    ${adv?"":`<p class="muted">${t("recGeneralHint")}</p>`}
    <div class="controls">
      ${rec.recording
        ?`<button class="btn primary big" type="button" id="recStopBtn">${t("recStop")}</button>
          <strong class="big-display" id="recTimer" aria-live="polite">${t("recRecording")} 0:00.0</strong>`
        :`<button class="btn primary big" type="button" id="recStartBtn">${t("recStart")}</button>`}
      <label class="btn" for="recImportFile" style="display:inline-flex;align-items:center">${t("recImport")}</label>
      <input type="file" id="recImportFile" accept="audio/*" class="sr">
      ${hasAudio?`<button class="btn danger" type="button" id="recDeleteBtn">${t("recDelete")}</button>`:""}
    </div>
    ${hasAudio?`<p class="muted">${esc(rec.name||"")} · ${fmtTime(rec.duration)}</p>
    <canvas id="recWave" class="waveform" height="90" aria-label="waveform"></canvas>
    <p class="big-display" id="recTime">${fmtTime(recAudio.currentTime)} / ${fmtTime(rec.duration)}</p>
    <input type="range" id="recPos" class="rec-pos" min="0" max="${rec.duration||0}" step="0.05"
      value="${recAudio.currentTime||0}" aria-label="${t("recPlay")}">
    <div class="controls">
      <button class="btn" type="button" id="recBackBtn">${t("recBack")}</button>
      <button class="btn primary big" type="button" id="recPlayBtn">${playing?t("recPause"):t("recPlay")} ${playing?"❚❚":"▶"}</button>
      <button class="btn" type="button" id="recFwdBtn">${t("recFwd")}</button>
    </div>
    <div class="controls">
      <label>${t("recRate")} <span id="recRateVal">${rec.rate.toFixed(2)}x</span>
        <input type="range" id="recRate" min="0.25" max="1.5" step="0.05" value="${rec.rate}" aria-label="${t("recRate")}"></label>
      <span class="muted">${pitchKeep?t("recPitchKeep"):t("recPitchNoKeep")}</span>
    </div>
    <div class="controls">
      <button class="btn" type="button" id="recSetA">${t("recSetA")}${rec.a!==null?" "+fmtTime(rec.a):""}</button>
      <button class="btn" type="button" id="recSetB">${t("recSetB")}${rec.b!==null?" "+fmtTime(rec.b):""}</button>
      <button class="btn" type="button" id="recClearAB">${t("recClearAB")}</button>
      ${rec.a!==null&&rec.b!==null?`<span class="pill">${t("recABLoop")} ${fmtTime(rec.a)} – ${fmtTime(rec.b)}</span>`:""}
    </div>`:`<p class="muted">${t("recNoAudio")}</p>`}
    ${rec.status?`<p class="feedback" aria-live="polite">${esc(rec.status)}</p>`:""}
    ${adv&&hasAudio?`<h4>${t("recAnalyze")}</h4><p class="muted">${t("recAnalyzeHint")}</p>
    <div class="controls">
      <button class="btn primary" type="button" id="recAnalyzeBtn" ${rec.buffer?"":"disabled"}>${t("recAnalyze")}</button>
      <label class="switch"><input type="checkbox" id="recMetroOn" ${rec.metroOn?"checked":""}>${t("recMetro")}</label>
      <label>BPM<input type="number" id="recMetroBpm" min="30" max="240" value="${rec.metroBpm}"></label>
    </div>
    ${rec.notes.length?`<h4>${t("recNotesTitle")} (${rec.notes.length})</h4>
    <div class="note-list">${rec.notes.map(n=>
      `<span class="pill ${n.confidence<0.65?"low-conf":""}">${esc(n.name)} · ${n.start.toFixed(2)}s · ${n.dur.toFixed(2)}s · ${t("recConfidence")} ${Math.round(n.confidence*100)}%${n.confidence<0.65?" · "+t("recLowConf"):""}</span>`).join("")}</div>
    <div class="controls">
      <button class="btn" type="button" id="recSaveTabBtn">${t("recSaveTab")}</button>
      <button class="btn" type="button" id="recMidiBtn">${t("recExportMidi")}</button>
    </div>`:""}
    <div class="controls">
      <button class="btn" type="button" id="recSaveLocalBtn">${t("recSaveLocal")}</button>
    </div>`:""}
    ${adv?`<h4>${t("recSavedList")}</h4>
    ${rec.saved.length?`<div class="saved-list">${rec.saved.map(r=>
      `<div class="bar-row"><strong>${esc(r.title)}</strong>
       <span class="muted">${new Date(r.createdAt).toLocaleString()} · ${fmtTime(r.duration)} · ${Math.round(r.size/1024)} KB</span>
       <button class="btn small" type="button" data-recload="${esc(r.id)}">${t("recLoad")}</button>
       <button class="btn small danger" type="button" data-recdel="${esc(r.id)}">${t("recRemove")}</button></div>`).join("")}</div>`
      :`<p class="muted">${t("recEmptyList")}</p>`}`:""}`;
  /* 事件 */
  const startBtn=$("#recStartBtn");
  if(startBtn)startBtn.addEventListener("click",async()=>{
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||typeof MediaRecorder==="undefined"){
      rec.status=t("recUnsupported");renderRecord();return;
    }
    try{
      stopMic();
      rec.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false}});
      const mimes=["audio/webm;codecs=opus","audio/webm","audio/mp4","audio/ogg;codecs=opus",""];
      const mime=mimes.find(m=>!m||MediaRecorder.isTypeSupported(m));
      rec.mediaRecorder=mime?new MediaRecorder(rec.stream,{mimeType:mime}):new MediaRecorder(rec.stream);
      rec.chunks=[];
      rec.mediaRecorder.ondataavailable=e=>{if(e.data&&e.data.size)rec.chunks.push(e.data);};
      rec.mediaRecorder.onstop=async()=>{
        const type=rec.mediaRecorder.mimeType||"audio/webm";
        const blob=new Blob(rec.chunks,{type});
        if(rec.stream){rec.stream.getTracks().forEach(tr=>tr.stop());rec.stream=null;}
        rec.recording=false;
        if(rec.timer){clearInterval(rec.timer);rec.timer=null;}
        const ext=type.includes("mp4")?"m4a":type.includes("ogg")?"ogg":"webm";
        await loadAudioBlob(blob,"Recording "+new Date().toLocaleString()+"."+ext);
      };
      rec.mediaRecorder.start(250);
      rec.recording=true;rec.startTs=Date.now();rec.status="";
      renderRecord();
      rec.timer=setInterval(()=>{
        const lab=$("#recTimer");
        if(lab)lab.textContent=t("recRecording")+" "+fmtTime((Date.now()-rec.startTs)/1000);
      },100);
    }catch(e){rec.status=t("recDenied");renderRecord();}
  });
  const stopBtn=$("#recStopBtn");
  if(stopBtn)stopBtn.addEventListener("click",()=>{
    if(rec.mediaRecorder&&rec.mediaRecorder.state!=="inactive")rec.mediaRecorder.stop();
  });
  const imp=$("#recImportFile");
  if(imp)imp.addEventListener("change",async e=>{
    const f=e.target.files[0];if(!f)return;
    await loadAudioBlob(f,f.name);
  });
  const del=$("#recDeleteBtn");
  if(del)del.addEventListener("click",()=>{
    stopRecMetro();recAudio.pause();recAudio.removeAttribute("src");recAudio.load();
    if(rec.url)URL.revokeObjectURL(rec.url);
    Object.assign(rec,{blob:null,url:null,name:"",buffer:null,duration:0,a:null,b:null,notes:[],status:""});
    renderRecord();
  });
  const playBtn=$("#recPlayBtn");
  if(playBtn)playBtn.addEventListener("click",async()=>{
    if(!recAudio.paused){recAudio.pause();stopRecMetro();renderRecord();return;}
    if(rec.a!==null&&(recAudio.currentTime<rec.a||(rec.b!==null&&recAudio.currentTime>=rec.b)))
      recAudio.currentTime=rec.a;
    recAudio.playbackRate=rec.rate;
    try{await recAudio.play();startRecMetro();}catch(e){rec.status=t("recDecodeFail");}
    renderRecord();
  });
  const back=$("#recBackBtn");if(back)back.addEventListener("click",()=>{recAudio.currentTime=Math.max(0,recAudio.currentTime-1);});
  const fwd=$("#recFwdBtn");if(fwd)fwd.addEventListener("click",()=>{recAudio.currentTime=Math.min(rec.duration||0,recAudio.currentTime+1);});
  const pos=$("#recPos");
  if(pos)pos.addEventListener("input",e=>{recAudio.currentTime=+e.target.value;drawWaveform();});
  const rate=$("#recRate");
  if(rate)rate.addEventListener("input",e=>{
    rec.rate=clampRate(+e.target.value);
    recAudio.playbackRate=rec.rate;
    const lab=$("#recRateVal");if(lab)lab.textContent=rec.rate.toFixed(2)+"x";
  });
  const setA=$("#recSetA");if(setA)setA.addEventListener("click",()=>{
    const c=clampAB(recAudio.currentTime,rec.b,rec.duration);rec.a=c.a;rec.b=c.b;renderRecord();});
  const setB=$("#recSetB");if(setB)setB.addEventListener("click",()=>{
    const c=clampAB(rec.a,recAudio.currentTime,rec.duration);rec.a=c.a;rec.b=c.b;renderRecord();});
  const clr=$("#recClearAB");if(clr)clr.addEventListener("click",()=>{rec.a=null;rec.b=null;renderRecord();});
  const wave=$("#recWave");
  if(wave)wave.addEventListener("click",e=>{
    if(!rec.duration)return;
    const r=wave.getBoundingClientRect();
    recAudio.currentTime=Math.max(0,Math.min(rec.duration,(e.clientX-r.left)/r.width*rec.duration));
    drawWaveform();
  });
  const metroOn=$("#recMetroOn");
  if(metroOn)metroOn.addEventListener("change",e=>{
    rec.metroOn=e.target.checked;
    if(rec.metroOn&&!recAudio.paused)startRecMetro();else stopRecMetro();
  });
  const metroBpm=$("#recMetroBpm");
  if(metroBpm)metroBpm.addEventListener("change",e=>{
    rec.metroBpm=Math.max(30,Math.min(240,+e.target.value||80));metro.bpm=rec.metroBpm;
  });
  const analyzeBtn=$("#recAnalyzeBtn");
  if(analyzeBtn)analyzeBtn.addEventListener("click",()=>{
    if(!rec.buffer)return;
    analyzeBtn.disabled=true;analyzeBtn.textContent=t("recAnalyzing");
    setTimeout(()=>{
      const ch0=rec.buffer.getChannelData(0);
      let mono=ch0;
      if(rec.buffer.numberOfChannels>1){
        const ch1=rec.buffer.getChannelData(1);
        mono=new Float32Array(ch0.length);
        for(let i=0;i<ch0.length;i++)mono[i]=(ch0[i]+ch1[i])/2;
      }
      let startSec=rec.a!==null?rec.a:0;
      let endSec=rec.b!==null?rec.b:rec.duration;
      let note="";
      if(endSec-startSec>120){endSec=startSec+120;note=t("recTooLong")+" ";}
      rec.notes=analyzeNotes(mono,rec.buffer.sampleRate,{startSec,endSec});
      rec.status=note+(rec.notes.length?"":t("recNoNotes"));
      renderRecord();
    },30);
  });
  const saveTab=$("#recSaveTabBtn");
  if(saveTab)saveTab.addEventListener("click",()=>{
    const tuning=TUNINGS[inst().defaultTuning].midi;
    const tab=notesToTab(rec.notes,tuning,{bpm:rec.metroBpm});
    const w=defaultWork(inst().id);
    w.title=(rec.name?rec.name.replace(/\.[^.]+$/,""):"Transcription").slice(0,60);
    w.bpm=Math.max(40,Math.min(208,rec.metroBpm));
    w.tab={steps:tab.steps,cells:tab.cells};
    w.notes="🎼 "+rec.notes.map(n=>n.name+" "+n.start.toFixed(2)+"s").join(" · ")+
      "\n"+t("recAnalyzeHint");
    state.works.push(w);state.activeWorkId=w.id;save();
    renderStudio();toast(t("recSavedTab"));
    const sc=$("#studioCard");if(sc)sc.scrollIntoView({behavior:"smooth"});
  });
  const midiBtn=$("#recMidiBtn");
  if(midiBtn)midiBtn.addEventListener("click",()=>{
    downloadBytes(safeFileName(rec.name.replace(/\.[^.]+$/,""),"stringpath-transcription")+".mid",
      notesToMidi(rec.notes,rec.metroBpm,rec.name||"Transcription"));
    toast(t("recMidiSaved"));
  });
  const saveLocal=$("#recSaveLocalBtn");
  if(saveLocal)saveLocal.addEventListener("click",async()=>{
    try{await saveRecordingLocal();rec.status=t("recSaveOk");}
    catch(e){rec.status=t("recSaveFail");}
    renderRecord();
  });
  $$("#recordCard [data-recload]").forEach(b=>b.addEventListener("click",async()=>{
    try{
      const item=await recDbOp("readonly",s=>s.get(b.dataset.recload));
      if(item&&item.blob)await loadAudioBlob(item.blob,item.title);
    }catch(e){rec.status=t("recSaveFail");renderRecord();}
  }));
  $$("#recordCard [data-recdel]").forEach(b=>b.addEventListener("click",async()=>{
    try{await recDbOp("readwrite",s=>s.delete(b.dataset.recdel));await refreshSavedRecordings();}
    catch(e){rec.status=t("recSaveFail");}
    renderRecord();
  }));
  if(hasAudio)requestAnimationFrame(drawWaveform);
  if(adv&&!rec.savedLoaded)refreshSavedRecordings().then(()=>{if($("#recordCard"))renderRecord();});
}

Object.assign(window.__sp,{rec,recAudio,loadAudioBlob,renderRecord});

/* ===== 我的 ===== */
let deferredInstall=null;
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;renderMe();});
function renderMe(){
  const p=prog(),total=LESSONS[inst().id].length;
  const pct=total?Math.round(p.completed.length/total*100):0;
  $("#progressCard").innerHTML=`<h3>${t("progress")} · ${esc(loc(inst()))}</h3>
    <p class="big-display">${p.stars} ★</p>
    <div class="progress-bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <p>${t("doneLessons")} ${p.completed.length}/${total} · ${t("practiceMin")} ${p.minutes}${p.level?` · ${t("level")} ${esc(p.level)}`:""}</p>
    <div class="kv">${Object.values(INSTRUMENTS).map(i=>`<span class="pill">${esc(loc(i))} ${state.progress[i.id].stars}★ · ${state.progress[i.id].minutes}${t("min")}</span>`).join("")}</div>`;
  $("#settingsCard").innerHTML=`<h3>${t("settings")}</h3>
    <div class="controls">
      <label>${t("mode")}<select id="setMode">
        <option value="general" ${state.settings.mode==="general"?"selected":""}>${t("general")}</option>
        <option value="advanced" ${state.settings.mode==="advanced"?"selected":""}>${t("advanced")}</option></select></label>
      <label>${t("fontSize")}<select id="setFont">
        <option value="standard" ${state.settings.font==="standard"?"selected":""}>${t("fontStd")}</option>
        <option value="large" ${state.settings.font==="large"?"selected":""}>${t("fontLarge")}</option>
        <option value="xlarge" ${state.settings.font==="xlarge"?"selected":""}>${t("fontXLarge")}</option></select></label>
    </div>
    <label class="switch"><input type="checkbox" id="setHc" ${state.settings.hc?"checked":""}>${t("highContrast")}</label>
    <label class="switch"><input type="checkbox" id="setRm" ${state.settings.reduceMotion?"checked":""}>${t("reduceMotion")}</label>
    <label class="switch"><input type="checkbox" id="setLeft" ${state.settings.leftHand?"checked":""}>${t("leftHand")}</label>
    <div class="controls"><button class="btn" type="button" id="soundTestBtn">${t("soundTest")}</button></div>
    <p class="muted" id="soundMsg"></p>`;
  $("#setMode").addEventListener("change",e=>{state.settings.mode=e.target.value;save();applySettings();});
  $("#setFont").addEventListener("change",e=>{state.settings.font=e.target.value;save();applySettings();});
  $("#setHc").addEventListener("change",e=>{state.settings.hc=e.target.checked;save();applySettings();});
  $("#setRm").addEventListener("change",e=>{state.settings.reduceMotion=e.target.checked;save();applySettings();});
  $("#setLeft").addEventListener("change",e=>{state.settings.leftHand=e.target.checked;save();applySettings();});
  $("#soundTestBtn").addEventListener("click",async()=>{await unlockAudio();[60,64,67,72].forEach((m,i)=>pluck(m,i*0.22,0.55));$("#soundMsg").textContent=t("soundOk");});
  $("#installCard").innerHTML=`<h3>${t("installTitle")}</h3><p>${t("installText")}</p>
    ${deferredInstall?`<button class="btn primary" type="button" id="installBtn">${t("installBtn")}</button>`:""}`;
  const ib=$("#installBtn");if(ib)ib.addEventListener("click",async()=>{deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;renderMe();});
  $("#dataCard").innerHTML=`<h3>${t("dataTitle")}</h3>
    <div class="controls">
      <button class="btn" type="button" id="exportBtn">${t("exportBtn")}</button>
      <label class="btn" for="importFile" style="display:inline-flex;align-items:center">${t("importBtn")}</label>
      <input type="file" id="importFile" accept="application/json" class="sr">
      <button class="btn danger" type="button" id="resetBtn">${t("resetBtn")}</button>
    </div><p class="muted" id="dataMsg" aria-live="polite"></p>`;
  $("#exportBtn").addEventListener("click",()=>{
    const blob=new Blob([JSON.stringify(stripSecrets(state),null,2)],{type:"application/json"});
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="stringpath-hk-backup.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast(t("saved"));
  });
  $("#importFile").addEventListener("change",async e=>{
    const f=e.target.files[0];if(!f)return;
    try{const p=JSON.parse(await f.text());
      if(!p.settings||!p.progress)throw new Error("bad");
      const s=structuredClone(DEFAULT_STATE);Object.assign(s.settings,p.settings);
      for(const k of Object.keys(s.progress))Object.assign(s.progress[k],p.progress[k]||{});
      s.works=Array.isArray(p.works)?p.works.map(validateWork).filter(Boolean):[];
      s.activeWorkId=p.activeWorkId||null;if(p.todayChecks&&Array.isArray(p.todayChecks.keys))s.todayChecks=p.todayChecks;
      if(p.courseVersion!==2)migrateLegacyProgress(s.progress);
      s.courseVersion=2;
      state=s;currentLevel=prog().level&&/^L[0-5]$/.test(prog().level)?prog().level:"L0";save();applySettings();toast(t("importOk"));
    }catch(err){$("#dataMsg").textContent=t("importBad");}
  });
  $("#resetBtn").addEventListener("click",()=>{
    if(confirm(t("resetConfirm"))){state=structuredClone(DEFAULT_STATE);save();applySettings();toast(t("saved"));}
  });
}
/* 初始化 */
currentLevel=prog().level&&/^L[0-5]$/.test(prog().level)?prog().level:"L0";
save(); /* 寫回舊進度遷移結果 */
applySettings();
if("serviceWorker" in navigator&&location.protocol.startsWith("http")){
  navigator.serviceWorker.register("service-worker.js").catch(()=>{});
}
}
