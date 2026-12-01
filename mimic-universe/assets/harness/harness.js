(() => {
  'use strict';
  const root = document.getElementById('harness-overview');
  if (!root) return;
  const routes = {
    ehrqa: { name: '临床计算 · EHRQA', description: '只读 SQL 查询原始病历、参考训练样例，再提交数值答案。下方同步回放 13 道题的真实执行过程。' },
    medenv: { name: '模拟问诊 · MedEnv', description: '同一个 Agent 扮演医生，调用 LLM 病人模拟器与检查模拟器，再提交诊断并独立评分；下方可回放 5 个病例的真实问答。' },
    icu: { name: 'ICU 早期预警', description: '固定观察时点，查询已发生的记录，输出风险概率和依据；下方展示测试集中 3 个病例的取证与风险评估过程。' }
  };
  const tabs = [...root.querySelectorAll('[data-harness-route]')];
  const panel = root.querySelector('[role="tabpanel"]');
  const image = root.querySelector('.harness-diagram');
  const body = document.getElementById('harness-body');
  const toggle = document.getElementById('harness-toggle');
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setOpen = open => {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? '收起架构' : '展开架构';
  };
  const select = (key, updateURL = true) => {
    if (!Object.hasOwn(routes, key)) key = 'medenv';
    tabs.forEach(tab => {
      const active = tab.dataset.harnessRoute === key;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', `harness-tab-${key}`);
    image.src = `assets/harness/harness-${key}.svg`;
    image.alt = `MIMIC Universe Harness 接入示意：${routes[key].name}。任务与病例、通用 Agent 运行循环、任务工具、输出与独立评测。`;
    root.querySelector('#harness-route-name').textContent = routes[key].name;
    root.querySelector('#harness-route-description').textContent = routes[key].description;
    root.dataset.route = key;
    root.querySelector('.harness-replay-link').textContent = `查看${key==='medenv'?'问诊':key==='icu'?'预警':'EHRQA'}真实轨迹 ↓`;
    if (updateURL) {
      window.mimicReplay.selectRoute(key);
    }
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab.dataset.harnessRoute));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      tabs[next].focus();
      select(tabs[next].dataset.harnessRoute);
    });
  });
  toggle.addEventListener('click', () => setOpen(body.hidden));
  document.getElementById('harness-nav')?.addEventListener('click', () => {
    setOpen(true);
    root.scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'start' });
    toggle.focus({ preventScroll: true });
  });
  root.querySelector('.harness-replay-link').addEventListener('click', () => {
    const viewer = document.querySelector('.viewer');
    viewer.scrollIntoView({ behavior: reducedMotion() ? 'instant' : 'smooth', block: 'start' });
    document.getElementById('play')?.focus({ preventScroll: true });
  });
  for (const key of Object.keys(routes)) {
    const preload = new Image();
    preload.src = `assets/harness/harness-${key}.svg`;
  }
  window.addEventListener('mimic-routechange', event => select(event.detail.route, false));
  select(window.mimicReplay.route, false);
})();
