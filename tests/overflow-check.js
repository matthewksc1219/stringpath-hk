"use strict";
/* v1.4.1 溢出審計：390px × 字體3 × 語言3 × 模式2 × 深淺2，逐分頁/工具檢查
   - document scrollWidth <= innerWidth
   - 可見元素右邊界唔超出視窗（橫捲容器內部除外：fret-wrap/tab-wrap/tool-tabs/level-tabs）
   - 文字元素 scrollWidth<=clientWidth+1（截斷檢查，ellipsis 設計除外：brand span） */
const http=require("http"),fs=require("fs"),path=require("path"),{spawn}=require("child_process");
const ROOT=path.join(__dirname,".."),SHOTS=path.join(ROOT,"screenshots");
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
const AUDIT=`(()=>{
  const iw=window.innerWidth, out=[];
  const de=document.documentElement;
  if(de.scrollWidth>iw+1)out.push("DOC scrollWidth="+de.scrollWidth+" iw="+iw);
  if(document.body.scrollWidth>iw+1)out.push("BODY scrollWidth="+document.body.scrollWidth+" iw="+iw);
  const scrollable=el=>{let n=el;while(n&&n!==document.body){
    const cs=getComputedStyle(n);
    if((cs.overflowX==="auto"||cs.overflowX==="scroll")&&n.scrollWidth>n.clientWidth+1)return true;
    n=n.parentElement;}return false;};
  const els=document.querySelectorAll("body *");
  for(const el of els){
    const r=el.getBoundingClientRect();
    if(r.width===0||r.height===0)continue;
    const cs=getComputedStyle(el);
    if(cs.visibility==="hidden"||cs.display==="none")continue;
    if(el.closest(".page:not(.active)"))continue;
    if(el.classList.contains("skip")||el.classList.contains("sr"))continue;
    if(r.right>iw+1.5||r.left<-1.5){
      if(scrollable(el))continue;
      out.push("EDGE "+el.tagName+"."+(el.className&&el.className.baseVal!==undefined?"svg":String(el.className).split(" ").join("."))+
        " #"+(el.id||"")+" left="+Math.round(r.left)+" right="+Math.round(r.right)+" iw="+iw+
        " text="+JSON.stringify((el.innerText||el.value||"").slice(0,40)));
      if(out.length>14)break;
    }
  }
  // 文字截斷：有直接文字節點、非橫捲、非 ellipsis 設計
  for(const el of document.querySelectorAll("h1,h2,h3,p,button,label,.pill,.plan-main strong,.plan-main span,.brand strong,.stat-line span")){
    if(el.closest(".page:not(.active)"))continue;
    const cs=getComputedStyle(el);
    if(cs.display==="none"||cs.visibility==="hidden")continue;
    if(cs.textOverflow==="ellipsis")continue;
    if(el.scrollWidth>el.clientWidth+1.5&&cs.overflowX==="visible"){
      out.push("TRUNC "+el.tagName+"."+String(el.className).split(" ").join(".")+" sw="+el.scrollWidth+" cw="+el.clientWidth+
        " text="+JSON.stringify((el.innerText||"").slice(0,50)));
      if(out.length>20)break;
    }
  }
  // Safari 根源防護：grid 子項同控制列必須可收縮
  for(const el of document.querySelectorAll(".grid>*,.controls>*,.controls label")){
    if(el.closest(".page:not(.active)"))continue;
    const cs=getComputedStyle(el);
    if(cs.display==="none")continue;
    if(cs.minWidth!=="0px")out.push("MINW "+el.tagName+"."+String(el.className).split(" ").join(".")+" min-width="+cs.minWidth);
  }
  const brand=document.querySelector(".brand strong"),lang=document.querySelector("#langSel");
  if(brand&&lang){const a=brand.getBoundingClientRect(),b=lang.getBoundingClientRect();
    if(a.right>b.left+1)out.push("TOPBAR brand overlaps lang: brandRight="+Math.round(a.right)+" langLeft="+Math.round(b.left));}
  return out;
})()`;
async function main(){
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  const port=server.address().port,url=`http://127.0.0.1:${port}/index.html`;
  const chrome=spawn(CHROME,["--headless","--no-sandbox","--disable-gpu","--remote-debugging-port=9334","--autoplay-policy=no-user-gesture-required","about:blank"],{stdio:"ignore"});
  const failures=[];let checks=0;
  try{
    let targets=null;
    for(let i=0;i<50;i++){try{targets=await(await fetch("http://127.0.0.1:9334/json/list")).json();break;}catch(e){await sleep(200);}}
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
      if(r.exceptionDetails)throw new Error("eval fail: "+expr.slice(0,120)+" :: "+JSON.stringify(r.exceptionDetails).slice(0,300));
      return r.result.value;
    };
    const shot=async name=>{
      const r=await send(ws,"Page.captureScreenshot",{format:"png"});
      fs.writeFileSync(path.join(SHOTS,name),Buffer.from(r.data,"base64"));
    };
    const audit=async label=>{
      checks++;
      let out=null;
      for(let i=0;i<20;i++){try{out=await evl(AUDIT);break;}catch(e){await sleep(200);}}
      if(out===null)throw new Error("audit eval failed: "+label);
      if(out.length)failures.push(label+"\n  "+out.join("\n  "));
    };
    const click=async sel=>{await evl(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(el)el.click();})()`);await sleep(90);};

    await send(ws,"Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:true});
    for(const scheme of ["light","dark"]){
      await send(ws,"Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:scheme}]});
      for(const lang of ["zh-Hant","zh-Hans","en"]){
        for(const mode of ["general","advanced"]){
          for(const font of ["standard","large","xlarge"]){
            await send(ws,"Page.navigate",{url});
            for(let i=0;i<40;i++){if(await evl(`!!(window.__sp&&window.__sp.getState)`))break;await sleep(150);}
            await evl(`(()=>{const s=window.__sp.getState();s.settings.lang=${JSON.stringify(lang)};
              s.settings.mode=${JSON.stringify(mode)};s.settings.font=${JSON.stringify(font)};
              s.settings.instrument="ukulele";
              localStorage.setItem('stringpath-hk-v1',JSON.stringify(s));location.reload();})()`);
            await sleep(520);
            const tag=`${scheme}/${lang}/${mode}/${font}`;
            await audit(tag+" today");
            await click('.bottom-nav [data-page="courses"]');await audit(tag+" courses");
            await click("#lessonList [data-lesson]");await audit(tag+" lesson-detail");
            await click('.bottom-nav [data-page="tools"]');
            for(const tool of ["fretboard","chords","identify","circle","progression","tuner","metronome"]){
              const has=await evl(`!!document.querySelector('#toolTabs [data-tool="${tool}"]')`);
              if(!has)continue;
              await click(`#toolTabs [data-tool="${tool}"]`);
              await audit(tag+" tool:"+tool);
            }
            await click('.bottom-nav [data-page="practice"]');
            await click('#aiLocalBtn');
            await evl(`(()=>{const d=document.querySelector('.ai-settings');if(d)d.open=true;})()`);
            await audit(tag+" practice+ai-result+keysettings");
            await click('.bottom-nav [data-page="me"]');await audit(tag+" me");
            if(scheme==="dark"&&lang==="zh-Hant"&&mode==="advanced"&&font==="xlarge"){
              await click('.bottom-nav [data-page="practice"]');
              await evl(`document.querySelector('#aiCard').scrollIntoView({behavior:'instant'})`);
              await sleep(250);await shot("mobile390-ai-dark-xlarge.png");
              await evl(`document.querySelector('#loopCard').scrollIntoView({behavior:'instant'})`);
              await sleep(250);await shot("mobile390-loop-dark-xlarge.png");
              await evl(`window.scrollTo(0,0)`);await sleep(150);
              await shot("mobile390-practice-dark-xlarge.png");
              await click('.bottom-nav [data-page="today"]');await shot("mobile390-today-dark-xlarge.png");
            }
          }
        }
      }
    }
    // 三尺寸 xlarge 深色練習頁
    await send(ws,"Emulation.setEmulatedMedia",{features:[{name:"prefers-color-scheme",value:"dark"}]});
    for(const [w,h,label] of [[390,844,"mobile390"],[834,1112,"tablet834"],[1280,900,"desktop1280"]]){
      await send(ws,"Emulation.setDeviceMetricsOverride",{width:w,height:h,deviceScaleFactor:1,mobile:w<600});
      await send(ws,"Page.navigate",{url});
      for(let i=0;i<40;i++){if(await evl(`!!(window.__sp&&window.__sp.getState)`))break;await sleep(150);}
      await evl(`(()=>{const s=window.__sp.getState();s.settings.lang="zh-Hant";s.settings.mode="advanced";
        s.settings.font="xlarge";s.settings.instrument="ukulele";
        localStorage.setItem('stringpath-hk-v1',JSON.stringify(s));location.reload();})()`);
      await sleep(550);
      await click('.bottom-nav [data-page="practice"]');
      await audit(label+" dark/xlarge/advanced practice");
      await click('.bottom-nav [data-page="today"]');
      await audit(label+" dark/xlarge/advanced today");
      await shot(`${label}-today-dark-xlarge.png`);
    }
    console.log("overflow checks:",checks,"failures:",failures.length,"consoleErrors:",consoleErrors.length);
    if(failures.length){console.log(failures.slice(0,30).join("\n"));process.exitCode=1;}
    if(consoleErrors.length){console.log("console:",consoleErrors.join(" | "));process.exitCode=1;}
    if(!failures.length&&!consoleErrors.length)console.log("OVERFLOW CHECK PASSED");
    ws.close();
  }finally{chrome.kill();server.close();}
}
main().catch(e=>{console.error("OVERFLOW CHECK FAILED:",e.message);process.exit(1);});
