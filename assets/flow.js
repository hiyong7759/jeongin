/* 정인 공용 모션 엔진
   페이지 전체가 하나의 rAF 루프와 하나의 호흡 리듬을 공유한다.
   챕터(섹션별 연출)들은 이 엔진 위에 얹힌다. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const tasks = new Set();
  let rafId = 0, prevStamp = 0, elapsed = 0;

  function tick(now) {
    rafId = 0;
    const delta = prevStamp ? Math.min((now - prevStamp) / 1000, 0.05) : 0;
    prevStamp = now;
    elapsed += delta;
    tasks.forEach(fn => fn(elapsed, delta));
    if (tasks.size && !document.hidden) rafId = requestAnimationFrame(tick);
    else prevStamp = 0;
  }
  function wake() {
    if (!rafId && tasks.size && !document.hidden) rafId = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(rafId); rafId = 0; prevStamp = 0; }
    else wake();
  });

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smoothstep = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  window.JeonginMotion = {
    get reduced() { return reduce.matches; },
    get time() { return elapsed; },
    clamp, smoothstep,
    /* 4초 들숨 · 4초 날숨 : 사이트의 모든 호흡이 이 값을 공유한다 */
    breath(offset = 0) { return (Math.sin((elapsed + offset) * (Math.PI / 4)) + 1) / 2; },
    add(fn) {
      tasks.add(fn); wake();
      return () => {
        tasks.delete(fn);
        if (!tasks.size && rafId) { cancelAnimationFrame(rafId); rafId = 0; prevStamp = 0; }
      };
    },
    /* 화면에 보이는 동안에만 콜백을 돌린다 */
    whileVisible(el, fn, margin = '120px') {
      let stop = null;
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && !stop) stop = Motion.add(fn);
        else if (!entry.isIntersecting && stop) { stop(); stop = null; }
      }, { rootMargin: margin }).observe(el);
    },
    /* 요소가 지나가는 동안의 스크롤 진행률 0 → 1 */
    progress(el, span = 1) {
      const r = el.getBoundingClientRect();
      return clamp(-r.top / Math.max(1, r.height * span), 0, 1);
    }
  };
  const Motion = window.JeonginMotion;

  /* ---------- 스크롤 스크럽 : [data-scrub] 에 --p (0 → 1) 을 실어준다 ----------
     섹션마다 스크립트를 두지 않고 CSS 가 --p 하나로 연출을 받는다. */
  const scrubs = [...document.querySelectorAll('[data-scrub]')];
  if (scrubs.length) {
    const live = new Set();
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => e.isIntersecting ? live.add(e.target) : live.delete(e.target));
      update();
    }, { rootMargin: '20% 0px 20% 0px' });
    scrubs.forEach(el => io.observe(el));

    function update() {
      const vh = window.innerHeight;
      const start = vh * 0.94, end = vh * 0.34;
      live.forEach(el => {
        const r = el.getBoundingClientRect();
        const p = clamp((start - r.top) / Math.max(1, start - end), 0, 1);
        el.style.setProperty('--p', p.toFixed(3));
      });
    }
    let pending = false;
    const onScroll = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { update(); pending = false; });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  document.documentElement.classList.add('flow-ready');
})();
