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

  document.documentElement.classList.add('flow-ready');
})();
