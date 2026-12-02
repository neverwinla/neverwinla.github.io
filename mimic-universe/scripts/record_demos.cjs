/* Record the actual Chinese trajectory player, then encode silent H.264 MP4s.
 * NODE_PATH must expose Playwright; FFMPEG must point to an H.264-capable binary.
 * Usage: node scripts/record_demos.cjs http://localhost:8765/mimic-universe/
 */
const {chromium}=require('playwright');
const fs=require('node:fs/promises');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const url=process.argv[2]||'http://127.0.0.1:8765/mimic-universe/';
const out=path.resolve(__dirname,'../assets/demos');
const ffmpeg=process.env.FFMPEG;if(!ffmpeg)throw new Error('Set FFMPEG to an H.264-capable ffmpeg binary');
const cases=[
 {route:'ehrqa',id:'first_day_sofa__variant_3',speed:1},
 {route:'medenv',id:'medenv__20000057',speed:1},
 {route:'icu',id:'icu__stay30045159',speed:2}
];
const css=`
body{overflow:hidden;background:#fff}.topbar,.harness-overview,.demo-showcase,.run-bar,.task-tools,.task-list,.run-heading,.task-brief,.records,.toast{display:none!important}
.page{padding:0;max-width:none}.viewer{border:0}.replay-board{position:fixed;inset:0;padding:24px 32px;display:flex;flex-direction:column;background:#fff}
.play-task{display:block;margin:0 0 14px;padding-bottom:12px;border-bottom:1px solid var(--line)}.play-task strong{display:block;font-size:21px;line-height:1.55}.play-task span{display:block;font:12px/1.6 var(--mono);color:var(--muted);margin-top:5px}
.flow-bar{font-size:14px}.replay-panes{flex:1;min-height:0;gap:24px}.pane{min-height:0}.viewer .stream{height:auto;flex:1;min-height:0;padding:20px}
.stream-thought{font-size:17px;line-height:1.75}.stream-command,.stream-output{font-size:16px;line-height:1.65}.consultation-event .stream-command,.consultation-event .stream-output{font-size:19px;line-height:1.75}.consultation-event .stream-thought{font-size:16px}
.stream-label{font-size:13px}.replay-event header{font-size:14px}.stream-footer{display:none!important}.table-wrap table{font-size:14px}
.playback{flex:none;padding-top:8px;margin-top:12px}.controls,.playback-note{display:none!important}.step-track{margin-bottom:0}.step-track button{font-size:13px}
.evaluation{flex:none;margin-top:12px;padding:12px 16px}.risk-results{gap:24px}.risk-result p,.risk-result details{display:none}.risk-result strong{font-size:15px}.risk-probability{font-size:27px}.evaluation .answer-value.long{font-size:16px}
`;
(async()=>{
 await fs.mkdir(out,{recursive:true});const tmp=await fs.mkdtemp('/tmp/mimic-demo-recording-');
 const browser=await chromium.launch({args:['--no-sandbox']});const manifest=[];
 try{for(const c of cases){
  console.log('Recording',c.route);
  const context=await browser.newContext({viewport:{width:1440,height:810},deviceScaleFactor:1,colorScheme:'light',recordVideo:{dir:tmp,size:{width:1440,height:810}}});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(`${url}#run=${c.id}&harness=${c.route}`);
  await page.waitForFunction(c=>window.mimicReplay?.ready&&mimicReplay.runID===c.id,c);
  await page.evaluate(()=>mimicReplay.toggleTranslation());
  await page.waitForFunction(()=>mimicReplay.language==='zh-CN'&&!mimicReplay.translating);
  await page.addStyleTag({content:css});await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>mimicReplay.seek(mimicReplay.timing[1].end-.001));
  await page.screenshot({path:path.join(out,`${c.route}.jpg`),type:'jpeg',quality:90});
  await page.evaluate(speed=>{mimicReplay.seek(0);const s=document.querySelector('#speed');s.value=String(speed);s.dispatchEvent(new Event('change'));},c.speed);
  const start=Date.now();await page.evaluate(()=>mimicReplay.play());
  await page.waitForFunction(()=>mimicReplay.time>=mimicReplay.duration&&!mimicReplay.playing,null,{timeout:150000});
  await page.waitForTimeout(5000);
  await page.screenshot({path:path.join(tmp,`${c.route}-final.png`)});
  const seconds=(Date.now()-start)/1000;
  const replay=await page.evaluate(()=>({duration:mimicReplay.duration,steps:mimicReplay.timing.length}));
  const video=page.video();await context.close();const raw=await video.path();
  if(errors.length)throw new Error(errors.join('\n'));
  execFileSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-sseof',`-${seconds.toFixed(3)}`,'-i',raw,'-an','-c:v','libx264','-preset','slow','-crf','22','-pix_fmt','yuv420p','-r','25','-movflags','+faststart',path.join(out,`${c.route}.mp4`)],{stdio:'inherit'});
  const bytes=(await fs.stat(path.join(out,`${c.route}.mp4`))).size;
  manifest.push({...c,...replay,videoSeconds:seconds,bytes,language:'zh-CN',recorded:'2026-12-02',width:1440,height:810});
  console.log('Saved',c.route,seconds.toFixed(1)+'s',bytes+' bytes');
 }
 await fs.writeFile(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
 console.log('Recording complete. Inspection frames:',tmp);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
