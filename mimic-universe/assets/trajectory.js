
'use strict';
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const icon = (name, cls='') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json = v => JSON.stringify(v, null, 2) ?? 'null';
const display = v => v == null ? '—' : typeof v === 'object' ? json(v) : String(v);
const fmt = v => v == null ? '—' : Number(v).toLocaleString('en-US');
const seconds = v => v == null ? '—' : `${Number(v).toFixed(2)}s`;
const shortTokens = v => v == null ? '—' : v >= 10000 ? `${(v/1000).toFixed(1)}k` : fmt(v);
const ehrqaBundle = JSON.parse($('#trajectory-data').textContent);
let bundle = ehrqaBundle, runs = [], activeRoute = 'ehrqa', routeVersion = 0;
const bundleCache = new Map([['ehrqa', Promise.resolve(ehrqaBundle)]]);
const rememberedRuns = new Map();
const translationCache = new Map(), translationRequests = new Map();
let language = 'original', translationBusy = false, translationRequest = 0;
const untranslatedFields = new Set(['id','ref','record_id','call_id','tool_call_id','source','section','unit','units','unitname','unit_name','valueuom','rateuom','amountuom','statusdescription','route','category','gender','race','insurance','admission_type','admission_location','first_icu_unit','last_careunit','first_careunit']);
function translatedText(value){
 if(typeof value!=='string'||language!=='zh-CN')return value;
 const map=translationCache.get(activeRoute);
 return map?.get(value)??value;
}
function translatedValue(value,key=''){
 if(language!=='zh-CN'||untranslatedFields.has(key)||key.endsWith('_id')||key.endsWith('_ids'))return value;
 if(Array.isArray(value))return value.map(v=>translatedValue(v,key));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,translatedValue(v,k)]));
 return translatedText(value);
}
const translatedDisplay = (value,key='') => display(translatedValue(value,key));
const uiText = (original,chinese) => language==='zh-CN'?chinese:original;
async function loadTranslations(route){
 if(translationCache.has(route))return;
 if(!translationRequests.has(route)){
  const request=fetch(`assets/translations/${route}.zh-CN.json?v=20261201`).then(response=>{if(!response.ok)throw new Error(`HTTP ${response.status}`);return response.json()}).then(data=>{
   if(data?.version!==1||!data.translations||typeof data.translations!=='object'||Array.isArray(data.translations)||Object.values(data.translations).some(v=>typeof v!=='string'))throw new Error('Invalid translations');
   translationCache.set(route,new Map(Object.entries(data.translations)));
  }).finally(()=>translationRequests.delete(route));
  translationRequests.set(route,request);
 }
 return translationRequests.get(route);
}
function updateTranslationButton(){
 const button=$('#translate');if(!button)return;
 button.disabled=translationBusy;
 button.textContent=translationBusy?'加载中文…':language==='zh-CN'?'显示原文':'翻译为中文';
 button.setAttribute('aria-pressed',String(language==='zh-CN'));
 button.setAttribute('aria-busy',String(translationBusy));
 button.title=language==='zh-CN'?'切换当前轨迹为原文':'切换当前轨迹为中文';
 $('#replay-board')?.classList.toggle('is-translated',language==='zh-CN');
}
function refreshLanguage(){
 if(!run()||!$('#play'))return;
 pause();
 const scrollY=window.scrollY;
 const scrolls=['agent-stream','environment-stream'].map(id=>{const el=$('#'+id);return {id,ratio:el.scrollHeight>el.clientHeight?el.scrollTop/(el.scrollHeight-el.clientHeight):0}});
 resetStreams();renderTimeline();renderPlayer();
 const original=$('.original-question');if(original){original.textContent=translatedText(question(run()));original.lang=language==='zh-CN'?'zh-CN':'en'}
 $('#flow-thought').textContent=activeRoute==='ehrqa'?uiText('Thinking','思考'):'医生判断';
 $('#flow-action').textContent=activeRoute==='ehrqa'?uiText('Tool call','调用工具'):activeRoute==='medenv'?'提问 / 检查':'查询记录';
 $('#flow-output').textContent=activeRoute==='ehrqa'?uiText('Response','工具返回'):'获取反馈';
 updateTranslationButton();
 for(const {id,ratio} of scrolls){const el=$('#'+id);el.scrollTop=ratio*(el.scrollHeight-el.clientHeight)}
 window.scrollTo({top:scrollY,behavior:'instant'});
}
async function toggleTranslation(){
 if(!run()||translationBusy)return;
 pause();
 const request=++translationRequest, route=activeRoute;
 if(language==='zh-CN'){language='original';refreshLanguage();return}
 translationBusy=true;updateTranslationButton();
 try{
  await loadTranslations(route);
  if(request!==translationRequest||route!==activeRoute)return;
  language='zh-CN';translationBusy=false;refreshLanguage();
 }catch{
  if(request!==translationRequest||route!==activeRoute)return;
  translationBusy=false;updateTranslationButton();toast('中文加载失败，请点击重试');
 }
}

const routeInfo = {
 ehrqa: {name:'临床计算 · EHRQA', batch:'EHRQA · MIMIC-IV', doctor:'Agent', environment:'Environment', icon:'database'},
 medenv: {name:'模拟问诊 · MedEnv', batch:'MedEnv · 5 例问诊试跑', doctor:'医生 Agent', environment:'患者 / 检查模拟器', icon:'patient'},
 icu: {name:'ICU 早期预警', batch:'ICU 预警 · 测试集回放示例', doctor:'ICU 医生 Agent', environment:'病历与检查工具', icon:'monitor'}
};
const avatar = (kind, cls='') => `<img class="role-avatar ${cls}" src="assets/harness/icon-${kind}.svg" alt="">`;
const riskNames = {vasopressor_8h:'8h 升压药',intubation_24h:'24h 插管',kidney_failure_48h:'48h 肾衰'};
const toolLabels = {ask_patient:'医生提问',request_exam:'申请检查',diagnosis:'提交诊断',get_overview:'患者概况',get_history:'既往病史',get_vitals:'生命体征',get_labs:'化验结果',get_blood_gas:'血气分析',get_urine_output:'尿量记录',get_respiratory_support:'呼吸支持',get_infusions:'输液记录',get_orders:'医嘱',get_imaging_reports:'影像报告',get_microbiology:'微生物检查',get_medications:'给药记录',submit_assessment:'提交风险评估'};
function routeFromURL(){
 const p=new URLSearchParams(location.hash.slice(1)), key=p.get('harness'), id=p.get('run')||'';
 return Object.hasOwn(routeInfo,key)?key:id.startsWith('medenv__')?'medenv':id.startsWith('icu__')?'icu':'ehrqa';
}
function writeSelection(){
 const p=new URLSearchParams(location.hash.slice(1));p.set('harness',activeRoute);p.set('run',run().id);
 history.replaceState(null,'',`${location.pathname}${location.search}#${p}`);
 rememberedRuns.set(activeRoute,run().id);
}
async function selectRoute(key, requested){
 if(!Object.hasOwn(routeInfo,key))key='ehrqa';
 if(key===activeRoute&&runs.length){
  const index=requested?runs.findIndex(r=>r.id===requested):-1;
  if(index>=0&&index!==state.run)selectRun(index);else writeSelection();
  return;
 }
 const version=++routeVersion;
 ++translationRequest;translationBusy=false;
 pause();resetUiMotion();activeRoute=key;runs=[];state.run=0;state.time=0;state.step=-1;
 state.total=0;state.schedule=[];state.elements=[];state.lastIndex=-1;state.evaluationOpen=false;
 state.filter=state.eventFilter='all';$('#task-search').value='';$('#event-search').value='';
 $('#task-list').replaceChildren();$('#timeline').replaceChildren();$('#records').hidden=true;
 $('#run-page').innerHTML='<div class="empty route-loading" role="status">正在加载'+esc(routeInfo[key].name)+'轨迹…</div>';
 $('.viewer').dataset.route=key;$('.viewer').setAttribute('aria-busy','true');$('#export').disabled=true;
 $('#model-name').textContent='Agent runtime';$('#batch-kind').textContent=routeInfo[key].batch;$('#batch-summary').textContent='';
 $('#task-filters').hidden=key==='icu';
 $('#event-filters').innerHTML=key==='ehrqa'?'<button data-filter="all" class="active">全部</button><button data-filter="sql">SQL</button><button data-filter="error">错误</button>':key==='medenv'?'<button data-filter="all" class="active">全部</button><button data-filter="dialogue">问答</button><button data-filter="exam">检查</button><button data-filter="error">错误</button>':'<button data-filter="all" class="active">全部</button><button data-filter="error">错误</button>';
 window.dispatchEvent(new CustomEvent('mimic-routechange',{detail:{route:key}}));
 try{
  if(!bundleCache.has(key))bundleCache.set(key,fetch(`assets/trajectories/${key}.json`).then(r=>{if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json()}).catch(error=>{bundleCache.delete(key);throw error}));
  const loaded=await bundleCache.get(key);
  if(version!==routeVersion)return;
  if(!Array.isArray(loaded?.runs)||!loaded.runs.length)throw new Error('Empty trajectories');
  let translationFailed=false;
  if(language==='zh-CN'){
   try{await loadTranslations(key)}catch{if(version!==routeVersion)return;language='original';translationFailed=true}
   if(version!==routeVersion)return;
  }
  bundle=loaded;runs=loaded.runs;renderBatch();
  const id=requested||rememberedRuns.get(key)||(key==='ehrqa'?'sofa__variant_0':key==='medenv'?'medenv__20000057':null);
  const index=runs.findIndex(r=>r.id===id);selectRun(index<0?0:index);
  $('#export').disabled=false;$('.viewer').setAttribute('aria-busy','false');
  if(translationFailed)toast('中文加载失败，请点击按钮重试');
 }catch(error){
  if(version!==routeVersion)return;
  $('.viewer').setAttribute('aria-busy','false');
  $('#run-page').innerHTML='<div class="empty" role="alert">轨迹加载失败，请重试。 <button id="retry-route">重新加载</button></div>';
  $('#retry-route').onclick=()=>selectRoute(key,requested);
 }
}

const state = {run:0,step:-1,filter:'all',eventFilter:'all',playing:false,raf:0,lastFrame:0,speed:1,time:0,total:0,schedule:[],elements:[],lastIndex:-1,evaluationOpen:false};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let toastTimer;
const run = () => runs[state.run];
const task = r => r.metadata?.task || {};
const taskID = r => task(r).id || r.result?.task_id || r.id;
const correct = r => r.evaluation?.correct === true ? true : r.evaluation?.correct === false ? false : null;
const concept = r => r.presentation?.label || String(r.evaluation?.concept || taskID(r).split('__')[0]).replace(/_/g,' ').toUpperCase();
const type = r => activeRoute==='medenv'?'模拟问诊':activeRoute==='icu'?'ICU 预警':r.evaluation?.question_type || r.evaluation?.subset || 'trajectory';
const question = r => task(r).context?.question || task(r).instructions || '';
// Match the recorded question text, not variant IDs: later batches may reuse IDs.
const questionTranslations = new Map([
 ["By how many stages above stage 1 does this patient's maximum AKI progress?", '该患者的最高 AKI 分期比 1 期高出几期？'],
 ["By how many AKI stages above stage 1 does this patient progress within the first 24 hours of ICU admission?", '该患者入住 ICU 后前 24 小时内的最高 AKI 分期比 1 期高出几期？'],
 ["By how many stages above stage 2 does this patient's peak AKI progress?", '该患者的最高 AKI 分期比 2 期高出几期？'],
 ["What was this patient's cardiovascular SOFA component score on the first day of their ICU admission?", '该患者入住 ICU 第一天的心血管 SOFA 分项得分是多少？'],
 ["What is the maximum KDIGO AKI stage this patient reaches during their ICU stay?", '该患者在 ICU 住院期间达到的最高 KDIGO AKI 分期是多少？'],
 ["What is the maximum KDIGO AKI stage based on creatinine criteria for this patient during their ICU stay?", '按肌酐标准计算，该患者在 ICU 住院期间达到的最高 KDIGO AKI 分期是多少？'],
 ["What is the difference between this patient's creatinine-based and urine-output-based KDIGO AKI stages?", '该患者基于肌酐与基于尿量的 KDIGO AKI 分期相差多少（肌酐分期 − 尿量分期）？'],
 ["What was the maximum KDIGO AKI stage this patient reached within the first 24 hours of their ICU admission?", '该患者入住 ICU 后前 24 小时内达到的最高 KDIGO AKI 分期是多少？'],
 ["What is this patient's maximum SOFA score during their first 24 hours in the ICU?", '该患者入住 ICU 后前 24 小时内的最高 SOFA 总分是多少？'],
 ["What is this patient's CNS (GCS-based) SOFA component score during their first 24 hours in the ICU?", '该患者入住 ICU 后前 24 小时内，基于 GCS 的中枢神经系统 SOFA 分项得分是多少？'],
 ["What is the combined respiratory and cardiovascular SOFA component score during this patient's first 24 hours?", '该患者前 24 小时内的呼吸与心血管 SOFA 分项得分之和是多少？'],
 ["What was this patient's maximum SOFA score within their first 12 hours in the ICU?", '该患者入住 ICU 后前 12 小时内的最高 SOFA 总分是多少？'],
 ["What is this patient's renal SOFA component score during their first 24 hours in the ICU?", '该患者入住 ICU 后前 24 小时内的肾脏 SOFA 分项得分是多少？']
]);
const questionTitle = r => r.presentation?.title || questionTranslations.get(question(r)) || question(r);
function taskDescription(r){
 if(activeRoute==='medenv')return {ehr:false,patient:r.presentation.patient,details:`<dl class="task-brief consultation-brief" aria-label="问诊任务"><div><dt>模拟患者</dt><dd class="patient-summary">${avatar('patient')}<span>${esc(r.presentation.patient)}<br>主诉：${esc(r.presentation.label)}</span></dd></div><div><dt>医生需要完成</dt><dd>多轮询问病史，按需申请检查，汇总证据后提交诊断。</dd></div><div><dt>角色分工</dt><dd>医生：${esc(r.metadata.model_name)}<br>患者 / 检查 / Judge：${esc(r.presentation.patient_model)}</dd></div></dl>`};
 if(activeRoute==='icu')return {ehr:false,patient:`stay_id=${r.evaluation.stay_id}`,details:`<dl class="task-brief" aria-label="ICU 任务"><div><dt>当前观察时点 T</dt><dd>${esc(r.presentation.cutoff.replace('T',' '))}<br>入 ICU 后 24 小时</dd></div><div><dt>需要完成</dt><dd>查询 T 之前的记录，评估未来 8h 升压药、24h 插管和 48h 肾衰风险。</dd></div><div><dt>提交要求</dt><dd>概率 + 证据 ID + 理由；已发生的事件填 null。</dd></div></dl>`};
 const instructions=String(task(r).instructions||question(r));
 const ids=[...instructions.matchAll(/\b(subject_id|hadm_id|stay_id)\s*=\s*(\d+)/g)];
 const tools=(r.metadata?.tools||[]).map(t=>t.function?.name||t.name);
 const ehr=tools.includes('run_sql')&&tools.includes('submit_answer');
 return {ehr,ids,patient:ids.map(m=>`${m[1]}=${m[2]}`).join(' · '),
  details:ehr?`<dl class="task-brief" aria-label="任务要求"><div><dt>目标病例</dt><dd class="patient-ids">${ids.length?ids.map(m=>`<span>${esc(m[1])} <b>${esc(m[2])}</b></span>`).join(''):'见原始任务输入'}</dd></div><div><dt>需要完成</dt><dd>查询该患者的 MIMIC-IV 原始住院 / ICU 数据，计算题目中的评分或分期。可用只读 SQL 和同类问题的已标注示例。</dd></div><div><dt>提交要求</dt><dd>通过 <code>submit_answer</code> 提交一个数值；无法回答时提交 <code>not_applicable</code>。</dd></div></dl>`:''};
}
const action = s => s.assistant?.tool_calls?.[0]?.function || {};
const name = s => s.result?.name || action(s).name || (s.error ? 'model_error' : 'model_response');
const failed = s => s.result?.ok === false || Boolean(s.error);
function args(s){let a=action(s).arguments || {};if(typeof a==='string'){try{a=JSON.parse(a)}catch{return {raw:a}}}return a && typeof a==='object' ? a : {raw:a};}
function thinking(s){return display(s.thinking || args(s).thinking || s.assistant?.content || '').replace(/^—$/,'');}
function params(s){const a={...args(s)};delete a.thinking;return a;}
function sql(s){return params(s).query || params(s).sql || '';}
const outcome = s => s.error || s.result?.error || s.result?.output;
function commandText(s){
 if(activeRoute==='medenv'){const p=params(s);return display(p.question??p.exam_type??p.result??p.final_response??p);}
 return sql(s)||json(params(s));
}
function responseText(s){
 const o=outcome(s);
 if(activeRoute==='medenv'&&!failed(s)&&o&&typeof o==='object')return display(o.result??o.final_response??o);
 return display(o);
}
const shownThinking = s => translatedText(thinking(s));
function shownCommand(s){
 if(sql(s))return sql(s);
 if(activeRoute==='medenv')return translatedText(commandText(s));
 // Literal tool parameters stay as recorded; only narrative rationales are translated.
 const translateRationale=value=>{
  if(Array.isArray(value))return value.map(translateRationale);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,k==='rationale'?translatedText(v):translateRationale(v)]));
  return value;
 };
 return json(translateRationale(params(s)));
}
function shownResponse(s){
 if(activeRoute==='medenv')return translatedText(responseText(s));
 return translatedDisplay(outcome(s));
}
function stepRole(s,response=false){
 const n=name(s);
 if(activeRoute==='ehrqa')return null;
 if(!response)return {icon:'doctor',label:toolLabels[n]||n};
 if(activeRoute==='medenv')return n==='ask_patient'?{icon:'patient',label:'患者回答 · LLM'}:n==='request_exam'?{icon:'lab',label:'检查结果'}:{icon:'report',label:'诊断已提交'};
 return {icon:n==='get_vitals'||n==='get_respiratory_support'?'monitor':n==='get_labs'||n==='get_blood_gas'?'lab':'report',label:n==='submit_assessment'?'风险评估已提交':toolLabels[n]||n};
}

function sqlHTML(value){
  // Tokenize before escaping so model-provided text can never become markup.
  const re=/(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|\b(?:SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|AS|WITH|AND|OR|NOT|NULL|IS|IN|CASE|WHEN|THEN|ELSE|END|GROUP|BY|ORDER|LIMIT|DISTINCT|UNION|ALL|OVER|PARTITION|ROWS|BETWEEN|INTERVAL|ASC|DESC|HAVING|CAST|COALESCE|COUNT|MAX|MIN|AVG|SUM|ROUND|DATE_DIFF|EXTRACT)\b|\b\d+(?:\.\d+)?\b)/gi;
  let html='',last=0;
  for(const m of String(value).matchAll(re)){html+=esc(String(value).slice(last,m.index));const token=m[0];const kind=token.startsWith('--')||token.startsWith('/*')?'comment':token.startsWith("'")?'str':/^\d/.test(token)?'number':'key';html+=`<span class="sql-${kind}">${esc(token)}</span>`;last=m.index+token.length;}
  return html+esc(String(value).slice(last));
}
// Interaction animation is separate from the trajectory clock.
const disclosures = new Map();
const transientMotion = new Set();
const copyFeedback = new WeakMap();
let toastVersion=0;
function motion(el,frames,options={}){
 if(reducedMotion.matches||!el?.animate)return null;
 const a=el.animate(frames,{duration:220,easing:'cubic-bezier(.2,.75,.25,1)',...options});
 transientMotion.add(a);const done=()=>transientMotion.delete(a);a.addEventListener('finish',done);a.addEventListener('cancel',done);return a;
}
function disclosureVisible(el){return el instanceof HTMLDetailsElement?el.open:!el.hidden}
function showDisclosure(el,show){if(el instanceof HTMLDetailsElement)el.open=show;else el.hidden=!show}
function clearDisclosureStyles(el){for(const key of ['height','overflow','marginBottom','paddingTop','paddingBottom','borderTopWidth','borderBottomWidth','opacity'])el.style[key]=''}
function cancelDisclosure(el,settle=false){
 const entry=disclosures.get(el);if(!entry)return;
 disclosures.delete(el);cancelAnimationFrame(entry.raf);entry.animation?.cancel();
 clearDisclosureStyles(el);if(settle)showDisclosure(el,entry.show);
}
function setDisclosure(el,show){
 const details=el instanceof HTMLDetailsElement,visible=disclosureVisible(el);
 if(!disclosures.has(el)&&visible===show)return;
 const from=visible?el.getBoundingClientRect().height:0, before=getComputedStyle(el);
 const beforeBox={marginBottom:visible?before.marginBottom:'0px',paddingTop:visible?before.paddingTop:'0px',paddingBottom:visible?before.paddingBottom:'0px',borderTopWidth:visible?before.borderTopWidth:'0px',borderBottomWidth:visible?before.borderBottomWidth:'0px',opacity:visible?before.opacity:0};
 cancelDisclosure(el);
 if(reducedMotion.matches||!el.animate){showDisclosure(el,show);return}
 const entry={show,raf:0,animation:null};disclosures.set(el,entry);
 showDisclosure(el,true);if(!details)Object.assign(el.style,beforeBox);el.style.height=`${from}px`;el.style.overflow='hidden';
 // Lazy raw records are populated by the native toggle event before measurement.
 entry.raf=requestAnimationFrame(()=>{entry.raf=requestAnimationFrame(()=>{
  if(disclosures.get(el)!==entry)return;
  clearDisclosureStyles(el);const style=getComputedStyle(el),natural=el.getBoundingClientRect().height;
  const closed=details?el.querySelector(':scope > summary').getBoundingClientRect().height+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth):0;
  const target=show?natural:closed;
  const box=details?{}:{marginBottom:show?style.marginBottom:'0px',paddingTop:show?style.paddingTop:'0px',paddingBottom:show?style.paddingBottom:'0px',borderTopWidth:show?style.borderTopWidth:'0px',borderBottomWidth:show?style.borderBottomWidth:'0px',opacity:show?1:0};
  if(!details)Object.assign(el.style,beforeBox);el.style.height=`${from}px`;el.style.overflow='hidden';
  entry.animation=motion(el,[{height:`${from}px`,...(details?{}:beforeBox)},{height:`${target}px`,...box}],{duration:240,fill:'both'});
  const finish=()=>{if(disclosures.get(el)!==entry)return;showDisclosure(el,show);disclosures.delete(el);entry.animation?.cancel();clearDisclosureStyles(el)};
  if(entry.animation)entry.animation.onfinish=finish;else finish();
 })});
}
function toggleDisclosure(el){const show=!(disclosures.get(el)?.show??disclosureVisible(el));setDisclosure(el,show);return show}
function resetUiMotion(){
 clearTimeout(toastTimer);toastVersion++;$('#toast').hidden=true;
 for(const el of [...disclosures.keys()])cancelDisclosure(el,true);
 for(const animation of [...transientMotion])animation.cancel();
 $$('.click-ripple').forEach(el=>el.remove());
}
function positionTaskIndicator(){
 const list=$('#task-list'),selected=$('.task-item.selected',list);$('.task-indicator',list)?.remove();
 if(!selected)return;
 const marker=document.createElement('span');marker.className='task-indicator';marker.setAttribute('aria-hidden','true');marker.style.left=`${selected.offsetLeft}px`;marker.style.width=`${selected.offsetWidth}px`;list.append(marker);
}
function animateTaskChange(previous){
 const marker=$('.task-indicator');
 if(previous&&marker){const now=marker.getBoundingClientRect();if(now.width)motion(marker,[{transform:`translateX(${previous.left-now.left}px) scaleX(${previous.width/now.width})`},{transform:'translateX(0) scaleX(1)'}],{duration:300})}
 for(const el of [$('.run-heading'),$('.task-brief')])if(el)motion(el,[{opacity:.65},{opacity:1}],{duration:160});
}
function ripple(button,event){
 if(reducedMotion.matches||button.disabled||button.matches('.task-item')||!button.animate)return;
 const rect=button.getBoundingClientRect();if(!rect.width||!rect.height)return;
 const layer=document.createElement('span');layer.className='click-ripple';layer.setAttribute('aria-hidden','true');
 Object.assign(layer.style,{left:`${rect.left}px`,top:`${rect.top}px`,width:`${rect.width}px`,height:`${rect.height}px`,borderRadius:getComputedStyle(button).borderRadius,color:button.classList.contains('primary')?'#fff':'var(--blue)'});
 const circle=document.createElement('i'),size=Math.max(rect.width,rect.height)*2;
 const x=event.type==='pointerdown'?event.clientX-rect.left:rect.width/2,y=event.type==='pointerdown'?event.clientY-rect.top:rect.height/2;
 Object.assign(circle.style,{width:`${size}px`,height:`${size}px`,left:`${x-size/2}px`,top:`${y-size/2}px`});layer.append(circle);(document.fullscreenElement||document.body).append(layer);
 const a=motion(circle,[{transform:'scale(0)',opacity:.2},{transform:'scale(1)',opacity:0}],{duration:420});
 if(a){a.addEventListener('finish',()=>layer.remove());a.addEventListener('cancel',()=>layer.remove())}else layer.remove();
}
function toast(message,success=false){
 const el=$('#toast'),version=++toastVersion;clearTimeout(toastTimer);el.getAnimations().forEach(a=>a.cancel());
 (document.fullscreenElement||document.body).append(el);el.replaceChildren();
 if(success){const mark=document.createElement('span');mark.innerHTML=icon('check');el.append(mark)}
 const label=document.createElement('span');label.textContent=message;el.append(label);el.hidden=false;
 motion(el,[{opacity:0,transform:'translate(-50%, 8px)'},{opacity:1,transform:'translate(-50%, 0)'}],{duration:170});
 toastTimer=setTimeout(()=>{
  const a=motion(el,[{opacity:1,transform:'translate(-50%, 0)'},{opacity:0,transform:'translate(-50%, 5px)'}],{duration:130});
  const hide=()=>{if(version===toastVersion)el.hidden=true};if(a)a.onfinish=hide;else hide();
 },1800);
}
function copied(button){
 if(!button?.isConnected)return;
 const prior=copyFeedback.get(button),original=prior?.original??button.innerHTML;clearTimeout(prior?.timer);
 button.innerHTML=icon('check');button.classList.add('copied');button.setAttribute('aria-label','已复制');
 motion($('svg',button),[{opacity:.3,transform:'scale(.7)'},{opacity:1,transform:'scale(1)'}],{duration:180});
 const timer=setTimeout(()=>{if(button.isConnected){button.innerHTML=original;button.classList.remove('copied');button.setAttribute('aria-label','复制工具参数')}copyFeedback.delete(button)},1600);
 copyFeedback.set(button,{original,timer});
}
async function copy(value,button){
 let ok=false;
 try{await navigator.clipboard.writeText(value);ok=true}catch{
  const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.opacity='0';(document.fullscreenElement||document.body).append(t);t.select();
  try{ok=document.execCommand('copy')}catch{}finally{t.remove();button?.focus({preventScroll:true})}
 }
 if(ok){copied(button);toast('已复制',true)}else toast('复制不可用，请使用导出按钮');
}
document.addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(b&&e.button===0)ripple(b,e)});
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(b&&e.detail===0)ripple(b,e);
 const summary=e.target.closest('summary');if(!summary||e.defaultPrevented||e.target.closest('button,a,input,select'))return;
 if(!reducedMotion.matches){e.preventDefault();toggleDisclosure(summary.parentElement)}
});
function download(value, filename){const url=URL.createObjectURL(new Blob([value],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function statusBadge(r){const c=correct(r);return `<span class="badge ${c===true?'good':c===false?'bad':''}">${icon(c===true?'check':c===false?'x':'file')}${c===true?'Correct':c===false?'Incorrect':'未评分'}</span>`;}
function renderBatch(){
 const graded=runs.filter(r=>correct(r)!==null), passed=graded.filter(r=>correct(r));
 $('#model-name').textContent=runs[0]?.metadata?.model_name||'Agent runtime';
 $('#batch-kind').textContent=routeInfo[activeRoute].batch;
 $('#batch-summary').textContent=activeRoute==='icu'?`测试集 ${bundle.summary.cases} 例 · 展示 ${runs.length} 条真实轨迹`:`${runs.length} 条轨迹 · ${passed.length} / ${graded.length} ${activeRoute==='medenv'?'例诊断匹配':'题正确'}${graded.length?` (${(100*passed.length/graded.length).toFixed(1)}%)`:''}`;
}
function renderTasks(){
 const q=$('#task-search').value.toLowerCase(), list=$('#task-list');list.replaceChildren();
 runs.forEach((r,i)=>{
  const c=correct(r);
  if(state.filter==='correct'&&c!==true||state.filter==='incorrect'&&c!==false)return;
  if(!`${taskID(r)} ${concept(r)} ${type(r)} ${question(r)} ${questionTitle(r)}`.toLowerCase().includes(q))return;
  const b=document.createElement('button'),v=String(taskID(r)).match(/__variant_(\d+)$/);
  b.className=`task-item${i===state.run?' selected':''}`;b.dataset.runIndex=String(i);b.title=`${taskID(r)} · ${type(r)}`;b.setAttribute('aria-current',String(i===state.run));
  b.innerHTML=`<i class="dot ${c===true?'good':c===false?'bad':''}"></i>${esc(concept(r))}${v?` <small>v${v[1]}</small>`:''}`;
  b.onclick=()=>{if(state.run!==i)selectRun(i)};list.append(b);
 });
 if(!list.children.length)list.innerHTML='<div class="small muted" style="padding:12px 0">没有匹配的任务</div>';
 positionTaskIndicator();
 $$('#task-filters button').forEach(b=>{b.classList.toggle('active',b.dataset.filter===state.filter);b.setAttribute('aria-pressed',String(b.dataset.filter===state.filter))});
}
function selectRun(index){
 const list=$('#task-list'),scrollLeft=list.scrollLeft,previous=$('.task-indicator')?.getBoundingClientRect(),changed=Boolean($('#play'))&&state.run!==index;resetUiMotion();
 pause();state.run=index;state.time=0;state.step=-1;state.eventFilter='all';state.evaluationOpen=false;
 state.elements=[];state.lastIndex=-1;state.total=0;state.schedule=[];
 for(const s of run().steps){
  const thought=thinking(s),command=commandText(s),out=responseText(s);
  const durations={thought:thought?Math.min(3,Math.max(1,thought.length/85)):0,action:Math.min(3.5,Math.max(1,command.length/220)),output:Math.min(4,Math.max(1.6,out.length/650)),hold:.8};
  const entry={start:state.total,...durations};entry.duration=durations.thought+durations.action+durations.output+durations.hold;state.total+=entry.duration;entry.end=state.total;state.schedule.push(entry);
 }
 // Keep the existing tabs (and their focus/geometry) when only selection changes.
 if($('.task-item',list)){
  $$('.task-item',list).forEach(b=>{const selected=Number(b.dataset.runIndex)===index;b.classList.toggle('selected',selected);b.setAttribute('aria-current',String(selected))});
  positionTaskIndicator();
 }else renderTasks();
 renderRun();renderTimeline();renderPlayer();
 list.scrollLeft=scrollLeft;
 const active=$('.task-item.selected',list);
 if(active){
  const left=active.offsetLeft,right=left+active.offsetWidth;
  if(left<list.scrollLeft)list.scrollLeft=Math.max(0,left-12);
  else if(right>list.scrollLeft+list.clientWidth)list.scrollLeft=right-list.clientWidth+12;
 }
 if(changed)animateTaskChange(previous);
 writeSelection();
}
function renderRun(){
 const r=run(),res=r.result||{},usage=res.usage||{},description=taskDescription(r);
 document.title=`${taskID(r)} · MIMIC Universe`;
 $('#model-name').textContent=r.metadata?.model_name||'Agent runtime';
 $('#records').hidden=false;$('#records').open=false;$('#event-search').value='';$('#timeline').replaceChildren();
 $('#record-count').textContent=`${r.steps.length} 步 · 完整输入与返回`;
 $('#run-page').innerHTML=`
 <div class="run-heading"><div><div class="task-label">当前任务<span>${esc(routeInfo[activeRoute].name)}</span></div><div class="task-id">${esc(taskID(r))} · ${esc(type(r))}</div><h1 class="question">${esc(questionTitle(r))}</h1>${questionTranslations.has(question(r))||activeRoute==='medenv'?`<p class="original-question" lang="${language==='zh-CN'?'zh-CN':'en'}">${esc(translatedText(question(r)))}</p>`:''}<div class="run-meta"><span>${r.steps.length} 次交互</span><span>运行 ${seconds(res.duration_seconds)}</span><span>${fmt((usage.input_tokens||0)+(usage.output_tokens||0))} tokens</span><button id="task-toggle" class="text-button" aria-expanded="false">原始任务与提示词 ↗</button><button id="evaluation-toggle" class="text-button" aria-expanded="false">查看评测 ↗</button><button id="config-toggle" class="text-button" aria-expanded="false">运行配置 ↗</button></div></div><div class="heading-actions"><button id="play" class="primary">${icon('play')} 播放轨迹</button></div></div>
 ${description.details}
 <pre id="task-document" class="document" hidden></pre><pre id="config-document" class="document" hidden></pre>
 <section class="replay-board" id="replay-board" aria-label="轨迹播放器">
 <div class="play-task"><strong>当前任务：${esc(questionTitle(r))}</strong>${description.patient?`<span>${esc(description.patient)}</span>`:''}</div>
 <div class="flow-bar"><span id="flow-thought">${activeRoute==='ehrqa'?uiText('Thinking','思考'):'医生判断'}</span><span class="connector"><i id="flow-a"></i></span><span id="flow-action">${activeRoute==='medenv'?'提问 / 检查':activeRoute==='icu'?'查询记录':uiText('Tool call','调用工具')}</span><span class="connector"><i id="flow-b"></i></span><span id="flow-output">${activeRoute==='ehrqa'?uiText('Response','工具返回'):'获取反馈'}</span><span id="play-state" role="status">READY</span></div>
 <div class="replay-panes"><section class="pane agent-pane"><header class="pane-header">${avatar('doctor')}<h2>${routeInfo[activeRoute].doctor}</h2><span class="pane-state" id="agent-state">READY</span></header><div class="stream" id="agent-stream" tabindex="0" aria-label="Agent 思考与工具调用"></div><footer class="pane-footer"><span id="agent-count">0 calls</span></footer></section>
 <section class="pane environment-pane"><header class="pane-header">${avatar(routeInfo[activeRoute].icon)}<h2>${routeInfo[activeRoute].environment}</h2><span class="pane-state" id="environment-state">WAITING</span></header><div class="stream" id="environment-stream" tabindex="0" aria-label="工具返回记录"></div><footer class="pane-footer"><span id="response-count">0 responses</span><label class="follow-label"><input id="follow" type="checkbox" checked>跟随输出</label></footer></section></div>
 <div class="playback"><div class="step-track" id="step-track" aria-label="跳转步骤"></div><div class="controls"><button id="play-bottom" class="primary">${icon('play')} 播放</button><button id="restart" title="从头播放">${icon('restart')}</button><button id="prev" title="上一步 (K)" aria-label="上一步">${icon('prev')}</button><button id="next" title="下一步 (J)" aria-label="下一步">${icon('next')}</button><label class="seek-wrap"><input id="seek" type="range" min="0" max="${state.total}" step="0.01" value="0" aria-label="回放进度"><span id="clock" class="clock" title="回放时间；实际运行耗时见任务栏"></span></label><label class="speed-label"><span>速度</span><select id="speed" aria-label="回放速度"><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option><option value="8">8×</option></select></label><button id="translate" class="translate-toggle" aria-pressed="false">翻译为中文</button><button id="fullscreen">全屏</button></div><div class="playback-note"><span id="player-counter">准备就绪</span></div></div>
 <section id="evaluation" class="evaluation" hidden aria-label="最终评测"></section>
 </section>`;
 const system=(r.steps[0]?.messages||[]).filter(m=>m.role==='system').map(m=>display(m.content)).join('\n\n');
 $('#task-document').textContent=`任务原文\n${task(r).instructions||question(r)}${system?'\n\nSystem prompt\n'+system:''}\n\n任务上下文\n${json(task(r).context||{})}`;
 const {task:ignored,...config}=r.metadata||{};$('#config-document').textContent=json({...config,result:res});
 for(const id of ['task','config'])$('#'+id+'-toggle').onclick=()=>{const el=$('#'+id+'-document');const show=toggleDisclosure(el);$('#'+id+'-toggle').setAttribute('aria-expanded',String(show))};
 $('#evaluation-toggle').onclick=()=>{state.evaluationOpen=!state.evaluationOpen;renderEvaluation();if(state.evaluationOpen)$('#evaluation').scrollIntoView({block:'nearest',behavior:'smooth'})};
 $('#translate').onclick=toggleTranslation;updateTranslationButton();
 $('#play').onclick=togglePlay;$('#play-bottom').onclick=togglePlay;$('#restart').onclick=()=>{seek(0);setPlaying(true)};
 $('#prev').onclick=()=>jump(state.step-1);$('#next').onclick=()=>jump(state.step+1);
 $('#seek').oninput=e=>seek(Number(e.target.value));$('#speed').value=String(state.speed);$('#speed').onchange=e=>state.speed=Number(e.target.value);
 $('#follow').onchange=()=>{if($('#follow').checked)followOutput()};
 $('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('#replay-board').requestFullscreen()}catch{toast('浏览器暂不支持全屏')}};
 run().steps.forEach((s,i)=>{const b=document.createElement('button');b.title=`Step ${i+1} · ${name(s)}`;b.setAttribute('aria-label',`查看第 ${i+1} 步`);b.classList.toggle('error',failed(s));b.innerHTML=`${String(i+1).padStart(2,'0')}<i></i>`;b.onclick=()=>jump(i);$('#step-track').append(b)});
 resetStreams();renderEvaluation();
}
function resetStreams(){
 state.elements=[];state.lastIndex=-1;
 $('#agent-stream').innerHTML=`<div class="empty-stream">${activeRoute!=='ehrqa'?avatar('doctor','empty-avatar')+'<strong>从医生的第一步开始</strong><span>回放提问、取证与最终提交</span>':''}<button id="start-in-pane" class="text-button">▶ 播放</button></div>`;
 $('#start-in-pane').onclick=togglePlay;
 $('#environment-stream').innerHTML=`<div class="empty-stream">${avatar(routeInfo[activeRoute].icon,'empty-avatar')}<strong>${activeRoute==='medenv'?'患者已就绪，等待医生提问':'等待工具调用'}</strong>${activeRoute==='medenv'?'<span>患者回答与检查结果将在这里逐步呈现</span>':''}</div>`;
}
function resultTable(s){
 const o=outcome(s);if(!o||failed(s))return null;
 if(Array.isArray(o.columns)&&Array.isArray(o.rows))return {columns:o.columns,rows:o.rows,total:o.row_count??o.rows.length,truncated:o.truncated};
 if(Array.isArray(o.examples)&&o.examples.length){const columns=Object.keys(o.examples[0]);return {columns,rows:o.examples.map(row=>columns.map(c=>row[c])),total:o.examples.length};}
 return null;
}
function createReplayEvent(s,index){
 const article=document.createElement('article');article.className='replay-event';article.dataset.index=index;
 const heading=(response=false)=>{const role=stepRole(s,response);return `<header>${role?avatar(role.icon):''}<span>${String(index+1).padStart(2,'0')}</span><strong>${esc(role?.label||name(s))}${role?`<small>${esc(name(s))}</small>`:''}</strong><span class="event-status"></span></header>`};
 if(activeRoute==='medenv')article.classList.add('consultation-event');
 article.innerHTML=heading()+`${thinking(s)?`<div class="thought-section"><div class="stream-label">${uiText('Thinking','思考')}</div><div class="stream-thought"></div></div>`:''}<div class="command-section" hidden><div class="stream-label">${sql(s)?'SQL':activeRoute==='medenv'?(name(s)==='ask_patient'?'向患者提问':name(s)==='request_exam'?'检查申请':'诊断结论'):uiText('Tool arguments','工具参数')}</div><pre class="stream-command"></pre></div><div class="stream-footer" hidden>${seconds(s.model_seconds)} model · ${fmt(s.usage?.input_tokens)} in / ${fmt(s.usage?.output_tokens)} out</div>`;
 const response=document.createElement('article');response.className='replay-event'+(failed(s)?' failed':'');response.dataset.index=index;response.innerHTML=heading(true);response.hidden=true;
 if(activeRoute==='medenv'){
  response.classList.add('consultation-event');
  if(name(s)==='request_exam'){
   const source=outcome(s)?.source;
   const label=source==='ehr'?'来自病历记录':source==='none'?'未找到检查结果':source?`来源：${source}`:'';
   if(label)response.insertAdjacentHTML('beforeend',`<span class="exam-source ${source==='none'?'unavailable':''}">${esc(label)}</span>`);
  }
 }
 const table=resultTable(s);
 if(table){response.insertAdjacentHTML('beforeend',`<div class="table-wrap"><table><thead><tr>${table.columns.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody></tbody></table></div><div class="table-note"></div>`)}
 else response.insertAdjacentHTML('beforeend',`<pre class="stream-output${failed(s)?' failed':''}"></pre>`);
 response.insertAdjacentHTML('beforeend',`<div class="stream-footer" hidden>${seconds(s.tool_seconds)} tool · ${failed(s)?'error':s.result?.terminal?'submitted':'returned'}</div>`);
 if(!state.elements.length){$('#agent-stream').replaceChildren();$('#environment-stream').replaceChildren()}
 $('#agent-stream').append(article);$('#environment-stream').append(response);
 return {article,response,thought:$('.stream-thought',article),command:$('.stream-command',article),output:$('.stream-output',response),table,rowCount:-1,thoughtText:'',commandText:'',outputText:'',outputStarted:false};
}
function revealText(el,full,progress,isSQL=false){
 if(!el)return;
 const count=progress>=1?full.length:Math.floor(full.length*progress), text=full.slice(0,count);
 if(el.textContent!==text){if(isSQL)el.innerHTML=sqlHTML(text);else el.textContent=text}
 el.classList.toggle('streaming',state.playing&&progress>0&&progress<1);
}
function updateReplayEvent(index,elapsed,complete=false){
 const s=run().steps[index],timing=state.schedule[index],el=state.elements[index];
 const ratio=(offset,length)=>Math.max(0,Math.min(1,(elapsed-offset)/Math.max(.001,length)));
 let tp=timing.thought?ratio(0,timing.thought):1,ap=ratio(timing.thought,timing.action),op=ratio(timing.thought+timing.action,timing.output);
 if(complete){tp=ap=op=1}else if(reducedMotion.matches){tp=tp>0?1:0;ap=ap>0?1:0;op=op>0?1:0}
 const outputStarted=complete||elapsed>timing.thought+timing.action;
 el.outputStarted=outputStarted;
 revealText(el.thought,shownThinking(s),tp);
 $('.command-section',el.article).hidden=!(complete||elapsed>=timing.thought);
 revealText(el.command,shownCommand(s),ap,Boolean(sql(s)));
 el.response.hidden=!outputStarted;
 if(outputStarted){
  if(el.table){
   const rows=el.table.rows,visible=op>=1?rows.length:Math.floor(rows.length*op);
   if(visible!==el.rowCount){
    const tbody=$('tbody',el.response);
    if(visible<el.rowCount)tbody.replaceChildren();
    const from=visible<el.rowCount?0:Math.max(0,el.rowCount);
    for(let i=from;i<visible;i++){const tr=document.createElement('tr');for(const [column,cell] of rows[i].entries()){const td=document.createElement('td');td.textContent=translatedDisplay(cell,el.table.columns[column]);td.title=display(cell);tr.append(td)}tbody.append(tr)}
    el.rowCount=visible;
    $('.table-note',el.response).textContent=`${visible} / ${rows.length} rows · ${el.table.columns.length} columns${el.table.truncated?' · 原始返回已截断':''}`;
   }
  }else revealText(el.output,shownResponse(s),op);
 }
 const done=complete||elapsed>=timing.duration-timing.hold;
 $('.stream-footer',el.article).hidden=ap<1;$('.stream-footer',el.response).hidden=!done;
 $('.event-status',el.article).textContent=ap>=1?'SENT':tp<1?'THINKING':'CALLING';
 $('.event-status',el.response).textContent=done?(failed(s)?'ERROR':'RETURNED'):'RECEIVING';
 el.article.classList.toggle('current',index===state.step);el.response.classList.toggle('current',index===state.step);
}
function clock(time){const value=Math.floor(Math.max(0,time));return `${Math.floor(value/60)}:${String(value%60).padStart(2,'0')}`}
function renderPlayer(){
 if(!run())return;
 const total=state.total,time=state.time;
 const index=time<=0?-1:Math.min(run().steps.length-1,state.schedule.findLastIndex(t=>t.start<time));
 state.step=index;
 if(index<state.lastIndex)resetStreams();
 if(index>=0){
  for(let i=state.elements.length;i<=index;i++){state.elements[i]=createReplayEvent(run().steps[i],i);if(i<index)updateReplayEvent(i,state.schedule[i].duration,true)}
  if(state.lastIndex>=0&&state.lastIndex<index)updateReplayEvent(state.lastIndex,state.schedule[state.lastIndex].duration,true);
  updateReplayEvent(index,time-state.schedule[index].start);
 }
 if(index!==state.lastIndex){
  state.elements.forEach((el,i)=>{el.article.classList.toggle('current',i===index);el.response.classList.toggle('current',i===index)});
  $$('.event').forEach(el=>el.classList.toggle('active',Number(el.dataset.index)===index));
 }
 state.lastIndex=index;
 $('#clock').textContent=`${clock(time)} / ${clock(total)}`;$('#seek').value=String(time);$('#seek').setAttribute('aria-valuetext',`${clock(time)}，第 ${Math.max(0,index+1)} 步`);
 $('#prev').disabled=index<=0;$('#next').disabled=!run().steps.length||index>=run().steps.length-1;
 const done=total>0&&time>=total;
 $('#play').disabled=!run().steps.length;$('#play-bottom').disabled=!run().steps.length;$('#restart').disabled=!run().steps.length;$('#seek').disabled=!run().steps.length;
 const t=index>=0?state.schedule[index]:null,e=t?time-t.start:0;
 const phase=!t?'ready':done?'done':e<t.thought?'thought':e<t.thought+t.action?'action':'output';
 for(const value of ['thought','action','output'])$('#flow-'+value).classList.toggle('active',phase===value);
 $('#flow-a').style.transform=`scaleX(${!t?0:Math.min(1,e/Math.max(.001,t.thought+t.action))})`;
 $('#flow-b').style.transform=`scaleX(${!t?0:Math.max(0,Math.min(1,(e-t.thought-t.action)/t.output))})`;
 $('#agent-state').textContent=done?'DONE':phase==='ready'?'READY':phase==='thought'?'THINKING':phase==='action'?'CALLING':'SENT';
 $('#environment-state').textContent=done?'DONE':phase==='output'?(failed(run().steps[index])?'ERROR':'RECEIVING'):'WAITING';
 $('#agent-count').textContent=`${Math.max(0,index+1)} / ${run().steps.length} calls`;
 $('#response-count').textContent=`${state.elements.filter(el=>el.outputStarted).length} responses`;
 $('#player-counter').textContent=index<0?'准备就绪':`Step ${index+1} / ${run().steps.length} · ${name(run().steps[index])}${done?' · 回放完成':''}`;
 $$('#step-track button').forEach((b,i)=>{const p=Math.max(0,Math.min(1,(time-state.schedule[i].start)/state.schedule[i].duration));$('i',b).style.transform=`scaleX(${p})`;b.classList.toggle('active',i===index);b.setAttribute('aria-current',i===index?'step':'false')});
 updatePlayButtons();renderEvaluation();if($('#follow').checked)followOutput();
}
function followOutput(){
 for(const id of ['agent-stream','environment-stream']){const el=$('#'+id);el.scrollTop=el.scrollHeight}
 const current=state.elements[state.step];if(!current)return;
 for(const el of [current.command,current.output,$('.table-wrap',current.response)])if(el)el.scrollTop=el.scrollHeight;
}
function updatePlayButtons(){
 if(!$('#play'))return;
 const done=state.total>0&&state.time>=state.total;
 const label=state.playing?'暂停':done?'重新播放':state.time>0?'继续播放':'播放轨迹';
 for(const id of ['play','play-bottom']){const b=$('#'+id);const next=icon(state.playing?'pause':done?'restart':'play')+' '+label;if(b.dataset.label!==label){b.innerHTML=next;b.dataset.label=label}b.setAttribute('aria-label',label)}
 $('#play-state').textContent=state.playing?'PLAYING':done?'COMPLETE':state.time>0?'PAUSED':'READY';$('#play-state').classList.toggle('running',state.playing);
}
function pause(){
 cancelAnimationFrame(state.raf);state.playing=false;state.lastFrame=0;
 $$('.streaming').forEach(el=>el.classList.remove('streaming'));updatePlayButtons();
}
function setPlaying(value){
 pause();if(!value||!run()?.steps.length||state.time>=state.total)return;
 state.playing=true;updatePlayButtons();state.raf=requestAnimationFrame(tick);
}
function tick(now){
 if(!state.playing)return;
 if(state.lastFrame)state.time=Math.min(state.total,state.time+Math.min(now-state.lastFrame,100)/1000*state.speed);
 state.lastFrame=now;renderPlayer();
 if(state.time>=state.total)pause();else state.raf=requestAnimationFrame(tick);
}
function togglePlay(){if(!run()?.steps.length)return;if(state.playing){pause();return}if(state.time>=state.total)seek(0);setPlaying(true)}
function seek(time){pause();state.time=Math.max(0,Math.min(state.total,Number(time)||0));state.evaluationOpen=false;renderPlayer()}
function jump(index){if(!run()?.steps.length)return;const i=Math.max(0,Math.min(run().steps.length-1,index));seek(state.schedule[i].end-.001)}
function setStep(index){jump(index)}
function replayStep(index){seek(state.schedule[index].start+.001);setPlaying(true);$('#replay-board').scrollIntoView({block:'start',behavior:reducedMotion.matches?'auto':'smooth'})}
function renderEvaluation(){
 const panel=$('#evaluation');if(!panel)return;
 const r=run(),ev=r.evaluation,c=correct(r),res=r.result||{};
 const visible=state.evaluationOpen||(state.total>0&&state.time>=state.total);
 panel.hidden=!visible;$('#evaluation-toggle').setAttribute('aria-expanded',String(visible));
 const evaluationKey=`${r.id}:${language}`;
 if(panel.dataset.run===evaluationKey)return;
 panel.dataset.run=evaluationKey;panel.classList.toggle('incorrect',c===false);
 if(activeRoute==='icu'){
  const probability=v=>v==null?'已发生 / 不适用':`${(v*100).toFixed(1)}%`;
  const label=v=>v==null?'不适用':v===1?'发生':'未发生';
  panel.innerHTML=`<h3>风险预测与真实标签</h3><div class="risk-results">${Object.entries(riskNames).map(([key,title])=>`<div class="risk-result"><strong>${esc(title)}</strong><div class="risk-probability">${probability(ev?.predictions?.[key])}</div><div class="muted small">真实标签：${label(ev?.labels?.[key])}</div><p>${esc(translatedText(res.submission?.[key]?.rationale||''))}</p><details><summary>支持证据</summary><p>${esc((res.submission?.[key]?.evidence||[]).join(' · '))}</p></details></div>`).join('')}</div>`;
  return;
 }
 const submitted=ev?.answer??ev?.prediction??res.submission?.answer??res.submission;
 const answer=(value,label)=>`<span class="answer">${label}<span class="answer-value${display(value).length>12?' long':''}">${esc(translatedDisplay(value))}</span></span>`;
 panel.innerHTML=`<h3>最终评测</h3><span class="verdict-label ${c===true?'good':c===false?'bad':''}">${c===true?(activeRoute==='medenv'?'✓ Judge 判定匹配':'✓ 答案正确'):c===false?(activeRoute==='medenv'?'× Judge 判定不匹配':'× 答案不匹配'):'未评分'}</span>${answer(submitted,'Agent')}${answer(ev?.gold,'Reference')}`;
}
function outputHTML(s){
 const o=outcome(s);if(failed(s))return `<pre class="error-box">${esc(translatedDisplay(o))}</pre>`;
 if(o==null)return '<div class="muted">此步骤没有记录工具返回。</div>';
 let columns,rows;if(Array.isArray(o.columns)&&Array.isArray(o.rows)){columns=o.columns;rows=o.rows}else if(Array.isArray(o.examples)&&o.examples.length){columns=Object.keys(o.examples[0]);rows=o.examples.map(row=>columns.map(c=>row[c]));}
 if(columns&&rows){return `<div class="table-wrap"><table><thead><tr>${columns.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,100).map(row=>`<tr>${row.map((cell,j)=>`<td title="${esc(display(cell))}">${esc(translatedDisplay(cell,columns[j]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="table-note">${fmt(o.row_count??rows.length)} rows · ${columns.length} columns${o.truncated?' · 原始工具返回已截断':''}${rows.length>100?' · 预览前 100 行，完整内容见原始记录':''}</div>`;}
 return `<pre class="code-block">${esc(translatedDisplay(o))}</pre>`;
}
function eventContent(s,index){
 const p=params(s),query=sql(s),thought=shownThinking(s);
 return `${thought?`<div class="block-label" style="color:var(--blue)">${icon('thought')} ${uiText('THINKING','思考')}</div><div class="thought-block">${esc(thought)}</div>`:''}<div class="spread"><div class="block-label">${icon('code')} ${query?'SQL QUERY':uiText('TOOL ARGUMENTS','工具参数')}</div><button class="text-button copy-action" title="复制工具参数" aria-label="复制工具参数">${icon('copy')}</button></div><pre class="code-block">${query?sqlHTML(query):esc(activeRoute==='medenv'?translatedDisplay(p):shownCommand(s))}</pre><div class="block-label">${icon(failed(s)?'x':'db')} ${failed(s)?uiText('ERROR','错误'):uiText('TOOL RESPONSE','工具返回')}</div>${outputHTML(s)}<details class="raw-details model-context"><summary>模型输入 · ${(s.messages||[]).length} 条消息</summary><pre class="code-block"></pre></details><details class="raw-details raw-record"><summary>原始记录 · JSON</summary><pre class="code-block"></pre></details><div class="event-footer"><span>Model ${seconds(s.model_seconds)} · Tool ${seconds(s.tool_seconds)} · ${fmt(s.usage?.input_tokens)} in / ${fmt(s.usage?.output_tokens)} out</span><button class="replay-here">回放此步 ↗</button></div>`;
}
function renderTimeline(){
 const query=$('#event-search').value.toLowerCase();const list=$('#timeline');for(const el of [...disclosures.keys()])cancelDisclosure(el,true);const previouslyOpen=new Set($$('.event[open]').map(e=>Number(e.dataset.index)));const first=!list.children.length;
 list.replaceChildren();let visible=0;
 run().steps.forEach((s,i)=>{
  if(state.eventFilter==='sql'&&!sql(s)||state.eventFilter==='error'&&!failed(s)||state.eventFilter==='dialogue'&&name(s)!=='ask_patient'||state.eventFilter==='exam'&&name(s)!=='request_exam')return;
  if(query&&!`${name(s)} ${thinking(s)} ${shownThinking(s)} ${json(params(s))} ${shownCommand(s)} ${display(outcome(s))} ${shownResponse(s)}`.toLowerCase().includes(query))return;
  visible++;const d=document.createElement('details');d.className=`event${i===state.step?' active':''}${failed(s)?' failed':''}${s.result?.terminal?' terminal':''}`;d.dataset.index=i;
  d.innerHTML=`<summary><span class="event-number">${s.step??i+1}</span><span class="event-icon">${icon(failed(s)?'x':s.result?.terminal?'check':sql(s)?'db':'code')}</span><div class="event-heading"><div class="event-name">${esc(name(s))}</div><div class="event-sub">${esc(shownThinking(s)||shownResponse(s))}</div></div>${failed(s)?'<span class="badge bad">error</span>':''}<span class="event-time">${seconds(s.duration_seconds)}</span>${icon('chevron','chevron')}</summary>`;
  d.addEventListener('toggle',()=>{if(!d.open||d.dataset.loaded)return;d.dataset.loaded='true';const content=document.createElement('div');content.className='event-content';content.innerHTML=eventContent(s,i);d.append(content);
   $('.copy-action',content).onclick=e=>copy(sql(s)||json(params(s)),e.currentTarget);
   $('.replay-here',content).onclick=()=>{replayStep(i)};
   $('.model-context',content).addEventListener('toggle',e=>{if(e.target.open)$('pre',e.target).textContent=json(s.messages||[])});
   $('.raw-record',content).addEventListener('toggle',e=>{if(e.target.open)$('pre',e.target).textContent=json(s)});
  });
  list.append(d);d.open=previouslyOpen.has(i)||(first&&i===state.step);
 });
 if(!visible)list.innerHTML='<div class="empty">没有匹配的步骤</div>';
 $$('#event-filters button').forEach(b=>{b.classList.toggle('active',b.dataset.filter===state.eventFilter);b.setAttribute('aria-pressed',String(b.dataset.filter===state.eventFilter))});
}
$('#theme').onclick=()=>{
 const dark=document.body.classList.toggle('dark');$('#theme').textContent=dark?'浅色':'深色';$('#theme').setAttribute('aria-pressed',String(dark));
 try{localStorage.setItem('mimic-trajectory-theme',dark?'dark':'light')}catch{}
};
try{if(localStorage.getItem('mimic-trajectory-theme')==='dark')document.body.classList.add('dark')}catch{}
$('#theme').textContent=document.body.classList.contains('dark')?'浅色':'深色';
$('#export').disabled=!runs.length;$('#export').onclick=()=>{if(run())download(json(run()),`${taskID(run()).replace(/[^a-zA-Z0-9._-]/g,'_')}.json`)};
$('#task-search').oninput=renderTasks;
$$('#task-filters button').forEach(b=>b.onclick=()=>{state.filter=b.dataset.filter;renderTasks()});
$('#event-filters').onclick=e=>{const b=e.target.closest('button[data-filter]');if(!b||!run())return;state.eventFilter=b.dataset.filter;renderTimeline()};
$('#event-search').oninput=()=>{if(run())renderTimeline()};
$('#expand-all').onclick=()=>$$('.event').forEach(e=>setDisclosure(e,true));$('#collapse-all').onclick=()=>$$('.event').forEach(e=>setDisclosure(e,false));
$('#records').addEventListener('toggle',()=>{if($('#records').open)pause()});
reducedMotion.addEventListener('change',()=>{resetUiMotion();if(run()&&$('#play'))renderPlayer()});
 window.addEventListener('resize',()=>positionTaskIndicator());
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
document.addEventListener('fullscreenchange',()=>{if($('#fullscreen'))$('#fullscreen').textContent=document.fullscreenElement?'退出全屏':'全屏'});
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||['INPUT','TEXTAREA','SELECT','BUTTON','SUMMARY','A'].includes(document.activeElement.tagName))return;
 if(e.key==='/'){e.preventDefault();$('#task-search').focus()}
 if(!run())return;
 if(e.key==='j'||e.key==='ArrowRight'){e.preventDefault();jump(state.step+1)}
 if(e.key==='k'||e.key==='ArrowLeft'){e.preventDefault();jump(state.step-1)}
 if(e.code==='Space'){e.preventDefault();togglePlay()}
});
window.mimicReplay={
 get ready(){return Boolean(runs.length)},get language(){return language},get translating(){return translationBusy},toggleTranslation,get route(){return activeRoute},get runID(){return run()?.id},selectRoute,get time(){return state.time},get duration(){return state.total},get step(){return state.step},get playing(){return state.playing},
 get timing(){return state.schedule.map(t=>({...t}))},seek,pause,play(){if(state.time>=state.total)seek(0);setPlaying(true)}
};
window.addEventListener('hashchange',()=>selectRoute(routeFromURL(),new URLSearchParams(location.hash.slice(1)).get('run')));
selectRoute(routeFromURL(),new URLSearchParams(location.hash.slice(1)).get('run'));

