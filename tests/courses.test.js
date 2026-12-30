"use strict";
/* 課程資料測試：三樂器各36課、每級6課、欄位齊、標題不重複、舊進度遷移 */
const assert=require("assert");
const {LEVELS,LESSONS,LEGACY_LESSON_MAP,migrateLegacyProgress}=require("../app.js");
let n=0;const ok=(c,m)=>{assert(c,m);n++;};
ok(LEVELS.length===6,"levels=6");
for(const inst of ["guitar","ukulele","bass"]){
  const lessons=LESSONS[inst];
  ok(lessons.length===36,inst+" 36 lessons, got "+lessons.length);
  const titles=new Set();
  for(const lv of LEVELS){
    ok(lessons.filter(l=>l.level===lv.id).length===6,inst+" "+lv.id+" 6 lessons");
  }
  lessons.forEach((l,i)=>{
    for(const f of ["level","zh","hans","en","goal","goalEn","practice","mistake","done"])
      ok(typeof l[f]==="string"&&l[f].trim().length>0,`${inst}[${i}] field ${f}`);
    ok(Array.isArray(l.steps)&&l.steps.length>=3&&l.steps.every(s=>s.trim().length>0),`${inst}[${i}] steps`);
    ok(!titles.has(l.zh),inst+" duplicate title "+l.zh);titles.add(l.zh);
    ok(l.level===LEVELS[Math.floor(i/6)].id,`${inst}[${i}] level order`);
  });
}
/* 舊進度遷移：v1.0.0 index -> v1.1.0，星不跌、去重排序 */
const legacy={ukulele:{completed:[0,1,2,3,4,5],stars:6},bass:{completed:[5,0,5],stars:2},guitar:{completed:[0,35],stars:2}};
migrateLegacyProgress(legacy);
assert.deepStrictEqual(legacy.ukulele.completed,[0,6,8,10,21,34]);n++;
assert.deepStrictEqual(legacy.bass.completed,[0,11]);n++;
ok(legacy.bass.stars===2,"stars never drop");
assert.deepStrictEqual(legacy.guitar.completed,[0,35]);n++;
for(const inst of ["ukulele","bass"])for(const v of Object.values(LEGACY_LESSON_MAP[inst]))
  ok(v>=0&&v<36,inst+" legacy target in range");
console.log(`COURSES TEST PASSED (${n} assertions)`);
