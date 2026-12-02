(() => {
 'use strict';
 const root=document.getElementById('task-demos');if(!root)return;
 const video=document.getElementById('demo-video'),toggle=document.getElementById('demo-toggle');
 const tabs=[...root.querySelectorAll('[data-demo-route]')],panel=document.getElementById('demo-panel');
 const clips={
  ehrqa:{name:'临床计算 · EHRQA',run:'first_day_sofa__variant_3'},
  medenv:{name:'模拟问诊 · MedEnv',run:'medenv__20000057'},
  icu:{name:'ICU 早期预警',run:'icu__stay30045159'}
 };
 const keys=Object.keys(clips),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let route='ehrqa',inView=true,suspended=false,changing=true,wantsPlayback=!reduced.matches;
 const label=()=>{toggle.textContent=video.paused?'播放演示':'暂停演示';toggle.setAttribute('aria-label',`${video.paused?'播放':'暂停'}${clips[route].name}演示`)};
 const play=()=>{if(wantsPlayback&&!suspended)video.play().catch(label)};
 const visibility=()=>{suspended=document.hidden||!inView;if(suspended)video.pause();else play();label()};
 const select=(key)=>{
  if(!clips[key])return;
  route=key;changing=true;
  tabs.forEach(t=>{const active=t.dataset.demoRoute===key;t.setAttribute('aria-selected',String(active));t.tabIndex=active?0:-1});
  panel.setAttribute('aria-labelledby',`demo-tab-${key}`);
  video.setAttribute('aria-label',`${clips[key].name}：真实轨迹中文回放录像`);
  video.poster=`assets/demos/${key}.jpg`;
  video.src=`assets/demos/${key}.mp4`;
  video.load();play();label();
 };
 video.muted=true;
 if(reduced.matches){video.removeAttribute('autoplay');video.pause()}
 video.addEventListener('playing',()=>{changing=false;wantsPlayback=true;label()});
 video.addEventListener('pause',()=>{if(!suspended&&!changing&&!video.ended)wantsPlayback=false;label()});
 video.addEventListener('ended',()=>{if(wantsPlayback)select(keys[(keys.indexOf(route)+1)%keys.length])});
 video.addEventListener('error',()=>{changing=false;label()});
 // Keep the existing trajectory player's global shortcuts out of native video controls.
 video.addEventListener('keydown',e=>e.stopPropagation());
 toggle.addEventListener('click',()=>{wantsPlayback=video.paused;if(wantsPlayback)play();else video.pause();label()});
 tabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>{wantsPlayback=!reduced.matches;select(tab.dataset.demoRoute)});
  tab.addEventListener('keydown',e=>{
   const next=e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:null;
   if(next===null)return;e.preventDefault();tabs[next].focus();tabs[next].click();
  });
 });
 new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;visibility()},{threshold:.1}).observe(video);
 document.addEventListener('visibilitychange',visibility);
 reduced.addEventListener('change',()=>{if(reduced.matches){wantsPlayback=false;video.pause();label()}});
 document.getElementById('demo-architecture').addEventListener('click',()=>document.getElementById('harness-nav').click());
 document.getElementById('demo-trajectory').addEventListener('click',async()=>{
  const clip=clips[route];wantsPlayback=false;video.pause();
  if(window.mimicReplay)await mimicReplay.selectRoute(route,clip.run);
  document.querySelector('.viewer').scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
  document.getElementById('play')?.focus({preventScroll:true});
 });
 select(route);
})();
