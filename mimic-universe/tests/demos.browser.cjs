const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.argv[2]||'http://127.0.0.1:8765/mimic-universe/';
(async()=>{const browser=await chromium.launch({args:['--no-sandbox']});try{
 const errors=[];
 const p=await browser.newPage({viewport:{width:1440,height:1100}});p.on('pageerror',e=>errors.push(String(e)));
 await p.goto(url);await p.waitForFunction(()=>document.querySelector('#demo-video').currentTime>.4);
 assert.deepEqual(await p.locator('#demo-video').evaluate(v=>[v.muted,v.playsInline,v.videoWidth,v.videoHeight]),[true,true,1440,810]);
 assert.equal(await p.locator('main > section').first().getAttribute('id'),'task-demos');
 assert.equal(await p.locator('main > section').nth(1).getAttribute('id'),'harness-overview');
 await p.locator('#demo-toggle').click();assert.equal(await p.locator('#demo-video').evaluate(v=>v.paused),true);
 const stopped=await p.locator('#demo-video').evaluate(v=>v.currentTime);await p.waitForTimeout(300);
 assert.equal(await p.locator('#demo-video').evaluate(v=>v.currentTime),stopped);
 await p.locator('#demo-toggle').click();await p.waitForFunction(()=>!document.querySelector('#demo-video').paused);
 // Exercise natural ended-driven rotation across all three video files.
 for(const next of ['medenv','icu','ehrqa']){
  // Fast-forward to a real ended event; SimpleHTTPServer does not support byte-range seeking.
  await p.locator('#demo-video').evaluate(v=>{v.playbackRate=16});
  await p.waitForFunction(k=>document.querySelector(`#demo-tab-${k}`).getAttribute('aria-selected')==='true',next);
  await p.waitForFunction(()=>{const v=document.querySelector('#demo-video');return v.readyState>=2&&!v.paused&&v.currentTime>.2});
 }
 await p.locator('#demo-tab-ehrqa').focus();await p.keyboard.press('ArrowRight');
 await p.waitForFunction(()=>document.querySelector('#demo-video').currentSrc.endsWith('/medenv.mp4'));
 await p.locator('#demo-trajectory').click();await p.waitForFunction(()=>mimicReplay.runID==='medenv__20000057');
 await p.waitForFunction(()=>document.querySelector('#demo-video').paused);
 assert.equal(await p.evaluate(()=>mimicReplay.route),'medenv');
 await p.locator('#demo-tab-icu').click();await p.waitForFunction(()=>!document.querySelector('#demo-video').paused);
 await p.locator('#demo-architecture').click();await p.waitForTimeout(600);
 assert.ok(await p.locator('#harness-overview').evaluate(el=>Math.abs(el.getBoundingClientRect().top)<100));
 await p.locator('#demo-tab-icu').click();await p.waitForFunction(()=>!document.querySelector('#demo-video').paused);
 await p.locator('#demo-toggle').click();await p.locator('#harness-nav').click();await p.waitForTimeout(500);
 await p.locator('#task-demos').scrollIntoViewIfNeeded();await p.waitForTimeout(500);
 assert.equal(await p.locator('#demo-video').evaluate(v=>v.paused),true,'manual pause survives leaving and returning');
 const m=await browser.newPage({viewport:{width:390,height:844},isMobile:true});m.on('pageerror',e=>errors.push(String(e)));
 await m.goto(url);await m.waitForFunction(()=>document.querySelector('#demo-video').currentTime>.2);
 assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await m.locator('#demo-tab-icu').click();await m.waitForFunction(()=>document.querySelector('#demo-video').currentSrc.endsWith('/icu.mp4'));
 await m.screenshot({path:'/tmp/mimic-demo-mobile.png'});
 const r=await browser.newPage({reducedMotion:'reduce'});r.on('pageerror',e=>errors.push(String(e)));
 await r.goto(url);await r.waitForFunction(()=>document.querySelector('#demo-video').readyState>=1);
 assert.equal(await r.locator('#demo-video').evaluate(v=>v.paused),true);
 await r.locator('#demo-toggle').click();await r.waitForFunction(()=>!document.querySelector('#demo-video').paused);
 assert.deepEqual(errors,[]);
 console.log('PASS: muted autoplay, three-clip cycling, pause, keyboard tabs, matching full trajectory, scroll shortcuts, offscreen pause, mobile layout and reduced motion.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
