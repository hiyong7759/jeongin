/* 정인 히어로 컨트롤러
   스크롤 진행률이 그대로 조립 진행률이 된다. 자동 재생 없음.
   WebGL이 안 되면 2D 장면(hero-scene-fallback.js)으로 내려간다. */
(() => {
  const host = document.querySelector('[data-scene="care"]');
  if (!host) return;
  const hero = host.closest('section') || host;
  const mount = host.querySelector('.care-scene__stage');
  const grid = hero.querySelector('.hero-grid');
  const M = window.JeonginMotion;
  const nodeEls = [...host.querySelectorAll('.care-node')];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine = window.matchMedia('(hover:hover) and (pointer:fine)');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;

  /* 라벨이 머무는 자리 : 따로 떨어져 있을 때 → 한 줄로 붙었을 때 */
  const compact = window.matchMedia('(max-width:760px)');
  const WIDE = [
    { from: [20, 67], to: [33, 76] },   // 몸
    { from: [80, 67], to: [50, 76] },   // 마음
    { from: [50, 90], to: [67, 76] }    // 관계
  ];
  const NARROW = [
    { from: [19, 60], to: [32, 71] },
    { from: [81, 60], to: [50, 71] },
    { from: [50, 84], to: [68, 71] }
  ];
  let LABEL = compact.matches ? NARROW : WIDE;
  compact.addEventListener('change', () => { LABEL = compact.matches ? NARROW : WIDE; layout(); });

  let fellBack = false;
  function fallback() {
    if (fellBack) return;
    fellBack = true;
    host.classList.remove('is-webgl');
    const s = document.createElement('script');
    s.src = 'assets/hero-scene-fallback.js?v=3';
    s.defer = true;
    document.body.appendChild(s);
  }

  const conn = navigator.connection;
  if (!mount || (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')))) {
    fallback();
    return;
  }

  let field = null, raf = 0, last = 0, running = false, visible = false;
  let assemble = reduce.matches ? 1 : 0, want = assemble, leave = 0, first = true;
  const pointer = { x: 0.5, tx: 0.5, a: 0, ta: 0 };

  function readScroll() {
    /* 04 · 05 와 같은 공식 : 붙는 순간 0, 떨어지기 직전 1.
       조립은 조금 먼저 끝나서, 완성된 상징을 볼 시간이 남는다. */
    const past = M ? M.pinScrub(hero, grid) : 0;
    want = reduce.matches ? 1 : clamp(past / 0.72, 0, 1);
    if (first) { first = false; assemble = want; }
    /* sticky 가 풀리면 히어로가 자연스럽게 올라가므로 따로 지우지 않는다 */
    leave = 0;
  }

  function layout() {
    const t = ease(assemble);
    nodeEls.forEach((el, i) => {
      const L = LABEL[i];
      if (!L) return;
      el.style.setProperty('--nx', mix(L.from[0], L.to[0], t).toFixed(2) + '%');
      el.style.setProperty('--ny', mix(L.from[1], L.to[1], t).toFixed(2) + '%');
    });
    host.style.setProperty('--assemble', t.toFixed(3));
    host.style.setProperty('--joined', ease((assemble - 0.72) / 0.28).toFixed(3));
    host.style.setProperty('--leave', leave.toFixed(3));
  }

  function frame(delta) {
    /* 휠을 튕겨도 정해진 속도로 따라간다 */
    if (M && delta && assemble !== want) { assemble = M.follow(assemble, want, delta); layout(); }
    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-delta * 6));
    pointer.a += (pointer.ta - pointer.a) * (1 - Math.exp(-delta * 4));
    field.render(delta, { assemble, leave, tilt: (pointer.x - 0.5) * pointer.a });
  }

  function tick(now) {
    if (!running) return;
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    frame(delta);
    raf = requestAnimationFrame(tick);
  }

  function sync() {
    const should = !!field && visible && !document.hidden;
    if (should === running) return;
    running = should;
    cancelAnimationFrame(raf);
    last = 0;
    host.classList.toggle('is-paused', !running);
    if (running) raf = requestAnimationFrame(tick);
    else if (field) frame(0);
  }

  function bind() {
    new ResizeObserver(() => { field.resize(); readScroll(); layout(); }).observe(host);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0 }).observe(host);
    document.addEventListener('visibilitychange', sync);

    let pending = false;
    const onScroll = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { readScroll(); layout(); pending = false; });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    host.addEventListener('pointermove', event => {
      if (!fine.matches || event.pointerType === 'touch' || !running) return;
      const r = host.getBoundingClientRect();
      pointer.tx = clamp((event.clientX - r.left) / r.width, 0, 1);
      pointer.ta = 1;
    }, { passive: true });
    host.addEventListener('pointerleave', () => { pointer.ta = 0; pointer.tx = 0.5; });

    nodeEls.forEach((el, i) => {
      const on = () => { field.hold(i, true); el.classList.add('is-ringing'); };
      const off = () => { field.hold(i, false); el.classList.remove('is-ringing'); };
      el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') on(); });
      el.addEventListener('pointerleave', off);
      el.addEventListener('focus', on);
      el.addEventListener('blur', off);
      el.addEventListener('click', () => { on(); setTimeout(off, 1600); });
    });
  }

  import('./hero-field.js?v=2')
    .then(mod => mod.createField(host, mount, { reduced: reduce.matches }))
    .then(f => {
      field = f;
      host.classList.add('is-webgl');
      bind();
      readScroll();
      layout();
      visible = true;
      sync();
    })
    .catch(err => {
      if (window.console && console.warn) console.warn('hero field unavailable:', err && err.message);
      fallback();
    });
})();
