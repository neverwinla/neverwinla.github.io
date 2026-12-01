/* Exercise Chinese/original switching on actual recorded trajectories. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const url=new URL(process.argv[2]||'http://127.0.0.1:8765/mimic-universe/');
url.hash='run=sofa__variant_0&harness=ehrqa';
const ready=(p,r)=>p.waitForFunction(r=>window.mimicReplay?.ready&&mimicReplay.route===r,r);
const chinese=p=>p.waitForFunction(()=>mimicReplay.language==='zh-CN'&&!mimicReplay.translating);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox']});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url.href);await ready(page,'ehrqa');
 const sourceData=await page.locator('#trajectory-data').textContent();
 await page.evaluate(()=>mimicReplay.seek(mimicReplay.duration));
 const original=await page.locator('.replay-panes').innerText();
 const clock=await page.evaluate(()=>[mimicReplay.time,mimicReplay.duration,mimicReplay.runID,location.hash]);
 await page.locator('#translate').click();await chinese(page);
 assert.equal(await page.locator('#translate').innerText(),'显示原文');
 assert.equal(await page.locator('#translate').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await page.evaluate(()=>[mimicReplay.time,mimicReplay.duration,mimicReplay.runID,location.hash]),clock);
 assert.equal(await page.evaluate(()=>mimicReplay.playing),false);
 assert.equal(await page.locator('#evaluation').isVisible(),true);
 const fidelity=await page.evaluate(async()=>{
  const dictionary=(await (await fetch('assets/translations/ehrqa.zh-CN.json')).json()).translations;
  const data=JSON.parse(document.querySelector('#trajectory-data').textContent),failures=[];
  for(const r of data.runs){
   await mimicReplay.selectRoute('ehrqa',r.id);mimicReplay.seek(mimicReplay.duration);
   for(let i=0;i<r.steps.length;i++){
    const s=r.steps[i],a=JSON.parse(s.assistant?.tool_calls?.[0]?.function?.arguments||'{}');
    const thought=s.thinking||a.thinking||s.assistant?.content||'';
    if(thought&&document.querySelector(`#agent-stream [data-index="${i}"] .stream-thought`).textContent!==(dictionary[thought]??thought))failures.push(`${r.id}:thought:${i}`);
    if(a.query&&document.querySelector(`#agent-stream [data-index="${i}"] .stream-command`).textContent!==a.query)failures.push(`${r.id}:SQL:${i}`);
    const o=s.result?.output;
    if(o?.rows){
     const cells=[...document.querySelectorAll(`#environment-stream [data-index="${i}"] tbody td`)];
     const numeric=o.rows.flat().filter(x=>typeof x==='number').map(String);
     const values=cells.map(td=>td.textContent);
     for(const v of numeric)if(!values.includes(v))failures.push(`${r.id}:number:${i}:${v}`);
    }
   }
  }return failures;
 });
 assert.deepEqual(fidelity,[]);
 assert.equal(await page.locator('#trajectory-data').textContent(),sourceData);
 await page.evaluate(()=>mimicReplay.selectRoute('ehrqa','sofa__variant_0'));
 await page.evaluate(()=>mimicReplay.seek(mimicReplay.duration));
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#export').click()]);
 const exported=JSON.parse(await fs.readFile(await download.path(),'utf8'));
 const sourceRun=JSON.parse(sourceData).runs.find(r=>r.id==='sofa__variant_0');
 assert.deepEqual(exported,sourceRun);
 await page.locator('#translate').click();
 assert.equal(await page.locator('.replay-panes').innerText(),original);
 assert.deepEqual(await page.evaluate(()=>[mimicReplay.time,mimicReplay.duration,mimicReplay.runID,location.hash]),clock);
 // Switching during playback pauses at the current frame and Chinese stays on seek/replay.
 await page.evaluate(()=>{mimicReplay.seek(mimicReplay.timing[1].start+1);mimicReplay.play()});
 const start=await page.evaluate(()=>mimicReplay.time);
 await page.locator('#translate').click();await chinese(page);
 assert.ok(await page.evaluate(t=>mimicReplay.time>=t&&mimicReplay.time<t+1,start));
 assert.equal(await page.evaluate(()=>mimicReplay.playing),false);
 await page.evaluate(()=>mimicReplay.seek(mimicReplay.timing[0].end-.001));
 assert.match(await page.locator('.stream-thought').first().innerText(),/[\u4e00-\u9fff]/);
 await page.locator('#records > summary').click();await page.locator('#expand-all').click();
 await page.locator('.event-content').first().waitFor();
 assert.match(await page.locator('.thought-block').first().innerText(),/[\u4e00-\u9fff]/);
 await page.locator('.raw-record summary').first().click();
 await page.waitForFunction(()=>document.querySelector('.raw-record pre').textContent.includes('thinking'));
 const raw=JSON.parse(await page.locator('.raw-record pre').first().textContent());assert.deepEqual(raw,sourceRun.steps[0]);
 // The chosen language follows task family/case changes, including diagnosis and rationale.
 await page.locator('#harness-tab-medenv').click();await ready(page,'medenv');await chinese(page);
 await page.evaluate(()=>mimicReplay.seek(mimicReplay.duration));
 assert.match(await page.locator('#agent-stream .stream-command').first().innerText(),/跌倒/);
 assert.match(await page.locator('#environment-stream .stream-output').first().innerText(),/[\u4e00-\u9fff]/);
 assert.match(await page.locator('#evaluation').innerText(),/扭伤/);
 await page.locator('.task-item').first().click();await page.evaluate(()=>mimicReplay.seek(mimicReplay.duration));
 assert.match(await page.locator('#agent-stream .stream-command').first().innerText(),/发热|发烧/);
 await page.locator('#harness-tab-icu').click();await ready(page,'icu');await chinese(page);
 await page.evaluate(()=>mimicReplay.seek(mimicReplay.duration));
 assert.deepEqual(await page.locator('.risk-probability').allTextContents(),['12.0%','43.0%','5.0%']);
 assert.match(await page.locator('.risk-result p').first().innerText(),/[\u4e00-\u9fff]/);
 await page.locator('#fullscreen').click();await page.waitForFunction(()=>!!document.fullscreenElement);
 await page.locator('#translate').click();assert.equal(await page.evaluate(()=>mimicReplay.language),'original');
 await page.locator('#fullscreen').click();await page.waitForFunction(()=>!document.fullscreenElement);
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true});mobile.on('pageerror',e=>errors.push(String(e)));
 await mobile.goto(url.href);await ready(mobile,'ehrqa');await mobile.evaluate(()=>mimicReplay.seek(mimicReplay.duration));
 await mobile.locator('#translate').click();await chinese(mobile);
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 // A late translation for the prior family must not overwrite the next family.
 const race=await browser.newPage();race.on('pageerror',e=>errors.push(String(e)));
 await race.route('**/translations/ehrqa.zh-CN.json*',async r=>{await new Promise(resolve=>setTimeout(resolve,750));await r.continue()});
 await race.goto(url.href);await ready(race,'ehrqa');await race.locator('#translate').click();
 await race.locator('#harness-tab-medenv').click();await ready(race,'medenv');await race.waitForTimeout(1000);
 assert.equal(await race.evaluate(()=>mimicReplay.language),'original');assert.equal(await race.locator('#translate').innerText(),'翻译为中文');
 // Failed loads leave the original readable and allow a retry at the same time.
 const failure=await browser.newPage();failure.on('pageerror',e=>errors.push(String(e)));
 await failure.route('**/translations/ehrqa.zh-CN.json*',r=>r.fulfill({status:503,body:'Unavailable'}));
 await failure.goto(url.href);await ready(failure,'ehrqa');await failure.evaluate(()=>mimicReplay.seek(mimicReplay.duration));
 await failure.locator('#translate').click();await failure.waitForFunction(()=>!mimicReplay.translating);
 assert.equal(await failure.evaluate(()=>mimicReplay.language),'original');
 assert.equal(await failure.locator('#translate').isEnabled(),true);
 await failure.unroute('**/translations/ehrqa.zh-CN.json*');await failure.locator('#translate').click();await chinese(failure);
 assert.equal(await failure.evaluate(()=>mimicReplay.time===mimicReplay.duration),true);
 assert.deepEqual(errors,[]);
 console.log('PASS: Chinese/original toggle, 67 EHRQA steps, SQL/numeric fidelity, timing, raw export, partial playback, detailed records, consultation, ICU probabilities, fullscreen/mobile, stale loads and retry.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
