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
    narrowHost: el.closest('[data-pin-narrow]'),
    mount: el.querySelector('[data-stage]'),
    kind: el.dataset.figure,
    field: null,
    want: false,
    p: 0,
    target: 0,
    first: true
  }));

  /* 초당 진행 한도 — 빠르게 튕겨도 이 속도로는 반드시 보인다 */
  const RATE = 0.72;
  function apply(it) {
    const v = it.p.toFixed(3);
    it.el.style.setProperty('--p', v);
    if (it.host !== it.el) it.host.style.setProperty('--p', v);
  }

  /* 고정된 요소가 실제로 멈춰 있는 거리 = 애니메이션의 길이.
     화면 위에 붙는 순간 0, 떨어지기 직전 1 이 되도록 맞춘다. */
  function ratio(host, pinEl, vh) {
    const r = host.getBoundingClientRect();
    if (pinEl) {
      const cs = getComputedStyle(pinEl);
      if (cs.position === 'sticky') {
        const top = parseFloat(cs.top) || 0;
        const travel = Math.max(1, r.height - pinEl.offsetHeight);
        return clamp((top - r.top) / travel, 0, 1);
      }
    }
    return clamp((vh * 0.45 - r.top) / Math.max(1, r.height - vh * 0.55), 0, 1);
  }

  function readAll() {
    const vh = window.innerHeight;
    const narrow = window.innerWidth <= 980;
    items.forEach(it => {
      /* 좁은 화면에서는 그림 자체가 고정된다 */
      const loose = narrow && it.narrowHost;
      const host = loose ? it.narrowHost : it.host;
      const pinEl = loose ? it.el : it.host.querySelector('[data-pin-el]');
      it.target = reduce.matches ? 1 : ratio(host, pinEl, vh);
      if (it.first) { it.first = false; it.p = it.target; apply(it); }
    });
  }

  let raf = 0, last = 0;
  function tick(now) {
    raf = 0;
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    let alive = false;
    items.forEach(it => {
      const gap = it.target - it.p;
      if (!it.want) {
        if (gap) { it.p = it.target; apply(it); if (it.field) it.field.render(0, it.p); }
        return;
      }
      alive = true;
      if (Math.abs(gap) > 0.0004) {
        const max = RATE * delta;
        it.p += Math.abs(gap) <= max ? gap : (gap > 0 ? max : -max);
        apply(it);
      }
      if (it.field) it.field.render(delta, it.p);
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

  /* 세부가 적힌 글줄의 화면 위치를 읽어, 입자의 출발점으로 넘긴다 */
  function lineOrigins(root) {
    const out = [];
    root.querySelectorAll('.triad p').forEach(p => {
      p.childNodes.forEach(n => {
        if (n.nodeType !== 3 || !n.textContent.trim()) return;
        const rg = document.createRange();
        rg.selectNodeContents(n);
        const b = rg.getBoundingClientRect();
        if (b.width) out.push({ cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: b.width, h: b.height });
      });
    });
    return out;
  }

  function uniteLayout(el) {
    const stage = el.querySelector('[data-stage]');
    const box = el.querySelector('.unite__box');
    if (!stage || !box) return null;
    const r = stage.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    const origins = lineOrigins(el).map(q => ({ x: q.cx - ox, y: oy - q.cy, w: q.w, h: q.h }));
    if (!origins.length) return null;
    return {
      origins,
      symbol: {
        cx: b.left + b.width / 2 - ox,
        cy: oy - (b.top + b.height / 2),
        h: b.height * 0.80
      }
    };
  }

  function load(it) {
    if (it.loading || it.field || !it.mount || weak) return;
    it.loading = true;
    import('./figure-field.js')
      .then(m => m.createFigure(it.mount, {
        kind: it.kind,
        layout: it.kind === 'unify' ? () => uniteLayout(it.el) : null
      }))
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
