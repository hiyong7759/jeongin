/* 섹션 장면 컨트롤러
   [data-figure] 한 개마다 입자 장면 하나. 진행률은 핀(sticky) 구간의 스크롤 거리에서 읽는다.
   화면에 들어오기 전에 끝나버리지 않도록, 섹션을 지나가는 동안 내내 진행된다. */
(() => {
  const figures = [...document.querySelectorAll('[data-figure]')];
  if (!figures.length) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const conn = navigator.connection;
  const weak = conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''));

  const items = figures.map(el => ({
    el,
    host: el.closest('[data-pin]') || el,
    mount: el.querySelector('[data-stage]'),
    kind: el.dataset.figure,
    field: null,
    want: false,
    p: 0
  }));

  function readAll() {
    const vh = window.innerHeight;
    const narrow = window.innerWidth <= 980;
    items.forEach(it => {
      /* 좁은 화면에서는 핀을 걸지 않는다. 대신 그림이 화면에 머무는 동안으로 구간을 잡는다 */
      const loose = narrow && it.el.hasAttribute('data-loose');
      const base = loose ? it.el : it.host;
      const r = base.getBoundingClientRect();
      const travel = loose ? (vh * 0.50 + r.height) : Math.max(1, r.height - vh * 0.55);
      const from = loose ? vh * 0.80 : vh * 0.45;
      const p = reduce.matches ? 1 : clamp((from - r.top) / travel, 0, 1);
      it.p = p;
      const v = p.toFixed(3);
      it.el.style.setProperty('--p', v);
      if (it.host !== it.el) it.host.style.setProperty('--p', v);
    });
  }

  let raf = 0, last = 0;
  function tick(now) {
    raf = 0;
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    let alive = false;
    items.forEach(it => {
      if (!it.field || !it.want) return;
      alive = true;
      it.field.render(delta, it.p);
    });
    if (alive && !document.hidden) raf = requestAnimationFrame(tick);
    else last = 0;
  }
  function wake() { if (!raf && !document.hidden) raf = requestAnimationFrame(tick); }

  let pending = false;
  const onScroll = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { readAll(); pending = false; wake(); });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { readAll(); items.forEach(i => i.field && i.field.resize()); wake(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

  function load(it) {
    if (it.loading || it.field || !it.mount || weak) return;
    it.loading = true;
    import('./figure-field.js')
      .then(m => m.createFigure(it.mount, { kind: it.kind }))
      .then(f => { it.field = f; it.el.classList.add('is-webgl'); readAll(); wake(); })
      .catch(() => { it.loading = false; it.mount = null; });
  }

  const near = new IntersectionObserver(es => {
    es.forEach(e => { if (e.isIntersecting) { load(items.find(i => i.el === e.target)); near.unobserve(e.target); } });
  }, { rootMargin: '500px 0px' });

  const vis = new IntersectionObserver(es => {
    es.forEach(e => { const it = items.find(i => i.el === e.target); if (it) it.want = e.isIntersecting; });
    wake();
  }, { rootMargin: '80px 0px' });

  items.forEach(it => { near.observe(it.el); vis.observe(it.el); });
  readAll();
})();
