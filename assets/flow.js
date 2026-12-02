/* 정인 : 페이지 전체를 관통하는 하나의 흐름
   - 공용 rAF 스케줄러 (window.JeonginMotion)
   - 문서 전체를 세로로 가로지르는 실(thread). 섹션이 바뀌어도 끊기지 않는다.
   - '정인의 관점'에서 세 가닥으로 갈라지고 '통합건강'에서 한 가닥으로 합쳐진다.
   - 스크롤 진행률만큼 그려지고, 흐름 입자가 그 위를 따라 내려간다.
   - 외부 라이브러리 없음 / prefers-reduced-motion 이면 정지 프레임 */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- 공용 스케줄러 : 페이지 전체가 하나의 프레임 루프를 쓴다 ---------- */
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

  const Motion = {
    get reduced() { return reduce.matches; },
    get time() { return elapsed; },
    clamp, smoothstep,
    /* 4초 들숨 · 4초 날숨. 사이트의 모든 호흡이 이 값을 공유한다. */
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
    }
  };
  window.JeonginMotion = Motion;

  /* ---------- 문서를 관통하는 실 ---------- */
  const main = document.querySelector('main');
  if (!main) return;
  const sections = [...main.querySelectorAll('section')];
  if (sections.length < 3) return;

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.id = 'flowThread';
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.innerHTML =
    '<defs>' +
      '<linearGradient id="flowInk" x1="0" y1="0" x2="0" y2="1" gradientUnits="objectBoundingBox">' +
        '<stop offset="0" stop-color="#bd7f5f"/>' +
        '<stop offset=".18" stop-color="#789983"/>' +
        '<stop offset=".62" stop-color="#5e836d"/>' +
        '<stop offset="1" stop-color="#bd7f5f"/>' +
      '</linearGradient>' +
    '</defs>' +
    '<g class="flow-strands">' +
      '<path class="flow-strand flow-strand--side" data-strand="0"/>' +
      '<path class="flow-strand flow-strand--side" data-strand="2"/>' +
      '<path class="flow-strand flow-strand--core" data-strand="1"/>' +
    '</g>' +
    '<g class="flow-marks"></g>';
  main.appendChild(svg);

  const strandEls = [...svg.querySelectorAll('.flow-strand')]
    .sort((a, b) => a.dataset.strand - b.dataset.strand);
  const coreStrand = strandEls[1];
  const marks = svg.querySelector('.flow-marks');

  const head = document.createElementNS(NS, 'circle');
  head.setAttribute('class', 'flow-head');
  head.setAttribute('r', '4.2');
  marks.appendChild(head);

  const motes = Array.from({ length: 5 }, (_, i) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('class', 'flow-mote');
    c.setAttribute('r', String(2.4 - i * 0.28));
    marks.appendChild(c);
    return { el: c, lag: 70 + i * 92, phase: i * 1.4 };
  });

  let W = 0, H = 0, anchors = [], split = null, strandLength = 0, narrow = false, threadStart = 0;

  const sectionById = id => main.querySelector('#' + id);

  function anchorPoints() {
    const mainTop = main.getBoundingClientRect().top + window.scrollY;
    const containerWidth = Math.min(1180, W - 40);
    const gutter = Math.max(0, (W - containerWidth) / 2);
    narrow = gutter < 72;

    /* 실은 본문을 가로지르지 않는다. 왼쪽 여백 안에서만 흐른다. */
    const base = narrow ? Math.min(20, W * 0.045) : gutter * 0.42;
    const amp = narrow ? Math.min(7, W * 0.013) : Math.min(30, gutter * 0.23);
    const lane = i => Math.max(8, base + (i % 2 ? amp : -amp));

    const points = [];
    const hero = sections[0].getBoundingClientRect();
    const heroBottom = hero.top + window.scrollY - mainTop + hero.height;
    points.push({ x: Math.max(8, base), y: heroBottom - hero.height * 0.16 });

    sections.forEach((section, i) => {
      if (i === 0) return;
      const r = section.getBoundingClientRect();
      const top = r.top + window.scrollY - mainTop;
      points.push({ x: lane(i), y: top + r.height * 0.5 });
    });

    const tail = sections[sections.length - 1].getBoundingClientRect();
    points.push({
      x: Math.max(8, base),
      y: tail.top + window.scrollY - mainTop + tail.height - 40
    });
    points.sort((a, b) => a.y - b.y);

    const diff = sectionById('difference');
    const integ = sectionById('integration');
    if (diff && integ) {
      const dr = diff.getBoundingClientRect(), ir = integ.getBoundingClientRect();
      const dTop = dr.top + window.scrollY - mainTop;
      const iTop = ir.top + window.scrollY - mainTop;
      split = {
        start: dTop + dr.height * 0.06,
        peak: dTop + dr.height * 0.74,
        end: iTop + ir.height * 0.46,
        max: narrow ? Math.min(9, W * 0.025) : Math.min(26, gutter * 0.26)
      };
    } else split = null;

    return points;
  }

  /* 앵커 사이를 부드럽게 잇는 에르미트 보간 (y 기준) */
  function interpX(y) {
    const a = anchors;
    if (!a.length) return 0;
    if (y <= a[0].y) return a[0].x;
    if (y >= a[a.length - 1].y) return a[a.length - 1].x;
    let i = 0;
    while (i < a.length - 2 && y > a[i + 1].y) i += 1;
    const p0 = a[i], p1 = a[i + 1];
    const dy = Math.max(1, p1.y - p0.y);
    const t = (y - p0.y) / dy;
    const prev = a[i - 1] || p0, next = a[i + 2] || p1;
    const m0 = ((p1.x - prev.x) / Math.max(1, p1.y - prev.y)) * 0.52;
    const m1 = ((next.x - p0.x) / Math.max(1, next.y - p0.y)) * 0.52;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p0.x
      + (t3 - 2 * t2 + t) * dy * m0
      + (-2 * t3 + 3 * t2) * p1.x
      + (t3 - t2) * dy * m1;
  }

  function spreadAt(y) {
    if (!split) return 0;
    if (y <= split.start || y >= split.end) return 0;
    return y < split.peak
      ? split.max * smoothstep((y - split.start) / (split.peak - split.start))
      : split.max * (1 - smoothstep((y - split.peak) / (split.end - split.peak)));
  }

  function build() {
    W = main.clientWidth;
    H = main.scrollHeight;
    if (!W || !H) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.style.height = H + 'px';
    anchors = anchorPoints();

    const step = 12;
    const d = ['', '', ''];
    const startY = Math.max(0, anchors[0].y);
    for (let y = startY; y <= H; y += step) {
      const x = interpX(y);
      const s = spreadAt(y);
      for (let k = 0; k < 3; k++) {
        const lane = k - 1;
        const wobble = s ? Math.sin(y * 0.009 + k * 2.1) * s * 0.22 : 0;
        const px = (x + lane * s + wobble).toFixed(1);
        d[k] += (y === startY ? 'M' : 'L') + px + ' ' + y;
      }
    }
    strandEls.forEach((el, k) => {
      el.setAttribute('d', d[k]);
      el.style.setProperty('--strand-spread', split ? '1' : '0');
    });
    threadStart = Math.max(0, anchors[0].y);
    strandLength = coreStrand.getTotalLength();
    strandEls.forEach(el => {
      el.style.strokeDasharray = strandLength;
    });
    paint();
  }

  /* 스크롤 진행률만큼 실이 그려진다 */
  let progress = 0, drawn = 0;
  function paint() {
    if (!strandLength) return;
    const mainTop = main.getBoundingClientRect().top + window.scrollY;
    const reach = window.scrollY + window.innerHeight * 0.78 - mainTop - threadStart;
    progress = clamp(reach / Math.max(1, H - threadStart), 0, 1);
    drawn = reduce.matches ? 1 : progress;
    const visible = strandLength * drawn;
    strandEls.forEach(el => { el.style.strokeDashoffset = strandLength - visible; });

    if (reduce.matches) { head.style.opacity = 0; motes.forEach(m => { m.el.style.opacity = 0; }); return; }

    const tip = coreStrand.getPointAtLength(clamp(visible, 0, strandLength));
    head.setAttribute('cx', tip.x);
    head.setAttribute('cy', tip.y);
    head.style.opacity = progress > 0.004 && progress < 0.999 ? 1 : 0;
  }

  function drift(time) {
    if (!strandLength || reduce.matches) return;
    const visible = strandLength * drawn;
    head.setAttribute('r', (3.6 + Motion.breath() * 1.6).toFixed(2));
    motes.forEach(m => {
      const wave = (Math.sin(time * 0.5 + m.phase) + 1) / 2;
      const at = visible - m.lag - wave * 46;
      if (at < 6) { m.el.style.opacity = 0; return; }
      const p = coreStrand.getPointAtLength(at);
      m.el.setAttribute('cx', p.x);
      m.el.setAttribute('cy', p.y);
      m.el.style.opacity = (0.22 + wave * 0.42).toFixed(3);
    });
  }

  let pending = false;
  const onScroll = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { paint(); pending = false; });
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  let resizeTimer = 0;
  const relayout = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(build, 140); };
  new ResizeObserver(relayout).observe(main);
  window.addEventListener('resize', relayout);
  reduce.addEventListener('change', () => { build(); });

  build();
  requestAnimationFrame(build);   /* 웹폰트·이미지 반영 후 한 번 더 */
  window.addEventListener('load', build);
  Motion.add(drift);

  /* ---------- 섹션 리듬 : 같은 이징, 같은 호흡 ---------- */
  document.documentElement.classList.add('flow-ready');
})();
