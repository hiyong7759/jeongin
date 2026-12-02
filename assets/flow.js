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
    },

    /* 초당 진행 한도 — 휠을 아무리 튕겨도 이 속도로는 반드시 보인다 */
    RATE: 0.72,
    follow(now, want, delta) {
      const gap = want - now;
      if (!gap) return now;
      const max = Motion.RATE * delta;
      return Math.abs(gap) <= max ? want : now + (gap > 0 ? max : -max);
    },

    /* 고정 구간 진행률.
       붙는 순간 0, 떨어지기 직전 1. 고정될 요소가 화면보다 크면
       핀을 풀고(해상도 무관) 요소가 보이는 동안으로 바꿔 읽는다. */
    pinScrub(host, pinEl) {
      const vh = window.innerHeight;
      if (pinEl) {
        const top = parseFloat(getComputedStyle(pinEl).top) || 0;
        const loose = pinEl.offsetHeight > vh - top + 2;
        host.classList.toggle('is-loose', loose);
        if (!loose && getComputedStyle(pinEl).position === 'sticky') {
          const r = host.getBoundingClientRect();
          const travel = Math.max(1, r.height - pinEl.offsetHeight);
          /* 문서 맨 위에 있는 구간은 고정점까지 올라올 수 없으므로 제자리를 0 으로 둔다 */
          const anchor = Math.min(top, r.top + window.scrollY);
          return clamp((anchor - r.top) / travel, 0, 1);
        }
      }
      const q = (pinEl || host).getBoundingClientRect();
      return clamp((vh * 0.80 - q.top) / Math.max(1, vh * 0.52 + q.height), 0, 1);
    }
  };
  const Motion = window.JeonginMotion;

  /* ---------- 스크롤 스크럽 : [data-scrub] 에 --p (0 → 1) 을 실어준다 ----------
     섹션마다 스크립트를 두지 않고 CSS 가 --p 하나로 연출을 받는다. */
  const scrubs = [...document.querySelectorAll('[data-scrub]')];
  if (scrubs.length) {
    const live = new Set();
    const now = new WeakMap();
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) { live.add(e.target); return; }
        live.delete(e.target);
        /* 화면 밖으로 나가면 따라가지 말고 바로 제자리로 */
        const el = e.target;
        const r = el.getBoundingClientRect();
        const vh = window.innerHeight;
        const p = clamp((vh * 0.94 - r.top) / Math.max(1, vh * 0.6), 0, 1);
        now.set(el, p);
        el.dataset.want = p;
        el.style.setProperty('--p', p.toFixed(3));
      });
      update();
      syncFollow();
    }, { rootMargin: '20% 0px 20% 0px' });
    scrubs.forEach(el => io.observe(el));

    let first = true;
    function update() {
      const vh = window.innerHeight;
      const start = vh * 0.94, end = vh * 0.34;
      live.forEach(el => {
        const r = el.getBoundingClientRect();
        const p = clamp((start - r.top) / Math.max(1, start - end), 0, 1);
        el.dataset.want = p;
        if (first || !now.has(el)) { now.set(el, p); el.style.setProperty('--p', p.toFixed(3)); }
      });
      first = false;
    }
    /* 스크롤을 멈춰도 목표치까지 정해진 속도로 따라간다 (보이는 동안만 돈다) */
    let stopFollow = null;
    const follower = (t, delta) => {
      live.forEach(el => {
        const want = parseFloat(el.dataset.want || '0');
        const cur = now.has(el) ? now.get(el) : want;
        if (Math.abs(want - cur) < 0.0005) return;
        const next = Motion.follow(cur, want, delta);
        now.set(el, next);
        el.style.setProperty('--p', next.toFixed(3));
      });
    };
    function syncFollow() {
      if (live.size && !stopFollow) stopFollow = Motion.add(follower);
      else if (!live.size && stopFollow) { stopFollow(); stopFollow = null; }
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

  /* 장면이 없는 고정 구간(02 · 03)도 화면에 안 맞으면 핀을 푼다 */
  const guards = [...document.querySelectorAll('[data-pin]')]
    .map(host => ({ host, pinEl: host.querySelector('[data-pin-el]') }))
    .filter(g => g.pinEl && !g.pinEl.hasAttribute('data-figure'));
  if (guards.length) {
    const check = () => guards.forEach(g => Motion.pinScrub(g.host, g.pinEl));
    let queued = false;
    const onMove = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { check(); queued = false; });
    };
    window.addEventListener('scroll', onMove, { passive: true });
    window.addEventListener('resize', onMove);
    check();
  }

  document.documentElement.classList.add('flow-ready');
})();
