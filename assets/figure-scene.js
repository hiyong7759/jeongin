/* 섹션 장면 컨트롤러
   [data-figure] 한 개마다 입자 장면 하나.
   섹션에 들어오면 정해진 시간 동안 한 번 재생하고 완성된 채로 남는다.
   스크롤로 끌지 않으므로 섹션을 늘리거나 고정할 필요가 없다.
   위로 완전히 벗어나면 처음으로 되돌려, 다시 내려올 때 또 보인다. */
(() => {
  const figures = [...document.querySelectorAll('[data-figure]')];
  if (!figures.length) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const conn = navigator.connection;
  const weak = conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''));

  /* 재생 시간(초) — 문구 한 줄마다 읽을 틈이 있도록 길게 잡는다.
     04 는 세 줄에 4.2초, 05 는 네 줄에 5.2초, 11 은 세 걸음에 3.4초 (한 줄당 약 1.3초) */
  const DUR = { self: 4.2, unify: 5.2, trail: 3.4 };
/* 장면이 화면에 다 들어왔을 때 재생을 시작한다. 첫 문구와 끝 문구가
     한 화면에 같이 있어야 흐름이 읽히기 때문이다. 머리글에 가린 부분은
     보이는 것으로 치지 않고, 화면보다 큰 장면은 화면을 채우면 다 본 것으로 친다. */
  const SLACK = 8;

  const items = figures.map(el => ({
    el,
    mount: el.querySelector('[data-stage]'),
    kind: el.dataset.figure,
    dur: DUR[el.dataset.figure] || 4.2,
    field: null,
    want: false,
    playing: false,
    p: 0
  }));

  function apply(it) { it.el.style.setProperty('--p', it.p.toFixed(3)); }

  function check() {
    const vh = window.innerHeight;
    const head = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pin-top')) || 0;
    items.forEach(it => {
      if (reduce.matches) {
        it.playing = true;
        if (it.p !== 1) { it.p = 1; apply(it); }
        return;
      }
      const r = it.el.getBoundingClientRect();
      if (!it.playing) {
        /* 머리글에 가린 부분은 보이는 것으로 치지 않는다 */
        const shown = Math.min(r.bottom, vh) - Math.max(r.top, head);
        if (shown >= Math.min(r.height, vh - head) - SLACK) it.playing = true;
      } else if (r.top > vh) {
        /* 섹션 위로 되돌아갔다 — 다음에 내려올 때 다시 보여준다 */
        it.playing = false;
        it.p = 0;
        apply(it);
      }
    });
  }

  let raf = 0, last = 0;
  function tick(now) {
    raf = 0;
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    let alive = false;
    items.forEach(it => {
      if (!it.want) {
        /* 화면 밖에서 재생이 걸렸으면 완성된 상태로 둔다 */
        if (it.playing && it.p < 1) { it.p = 1; apply(it); if (it.field) it.field.render(0, it.p); }
        return;
      }
      alive = true;
      if (it.playing && it.p < 1) { it.p = Math.min(1, it.p + delta / it.dur); apply(it); }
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
    requestAnimationFrame(() => { check(); pending = false; wake(); });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { check(); items.forEach(i => i.field && i.field.resize()); wake(); });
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

  /* 11 — 걸음마다의 머리선을 선분 목록으로 넘긴다.
     세 칸이 한 줄에 나란히 설 때는 칸 사이를 잇는 선분을 끼워, 끊긴 선이 하나가 되게 한다. */
  function trailLayout(el) {
    const stage = el.querySelector('[data-stage]');
    const steps = [...el.querySelectorAll('.step')];
    if (!stage || steps.length < 2) return null;
    const r = stage.getBoundingClientRect();
    if (!r.width) return null;
    const ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    const P = (x, y) => ({ x: x - ox, y: oy - y });

    const rects = steps.map(s => s.getBoundingClientRect());
    const segs = [];
    rects.forEach((b, i) => {
      segs.push({ a: P(b.left + 9, b.top), b: P(b.right, b.top), head: true, step: i });
      const n = rects[i + 1];
      if (n && Math.abs(n.top - b.top) < 4) segs.push({ a: P(b.right, b.top), b: P(n.left, n.top), head: false, step: i });
    });
    let total = 0;
    segs.forEach(s => { s.len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); total += s.len; });
    if (!total) return null;

    const strokes = [], knots = [];
    let acc = 0;
    segs.forEach(s => {
      const t0 = acc / total * 0.96, t1 = (acc + s.len) / total * 0.96;
      strokes.push({ a: s.a, b: s.b, len: s.len, t0, t1, step: s.step });
      if (s.head) knots.push({ x: s.a.x, y: s.a.y, t: t0, step: s.step });
      acc += s.len;
    });
    /* 표시 글자 바로 위의 빈 띠에서 일어난다 — 글자를 덮지 않는다 */
    const origins = steps.map(s => {
      const q = (s.querySelector('span') || s).getBoundingClientRect();
      return { x: q.left + q.width / 2 - ox, y: oy - (q.top - 5), w: q.width, h: 8 };
    });
    return { strokes, knots, origins, width: 2.6, knot: 8.5 };
  }

  const LAYOUT = { unify: uniteLayout, trail: trailLayout };

  function load(it) {
    if (it.loading || it.field || !it.mount || weak) return;
    it.loading = true;
    import('./figure-field.js?v=8')
      .then(m => m.createFigure(it.mount, {
        kind: it.kind,
        layout: LAYOUT[it.kind] ? () => LAYOUT[it.kind](it.el) : null
      }))
      .then(f => { it.field = f; it.el.classList.add('is-webgl'); check(); wake(); })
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
  check();
})();
