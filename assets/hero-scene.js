/* 정인 히어로
   몸 · 마음 · 관계에서 흩어져 있던 것이 한 사람의 중심(통합건강)으로 모이는 장면.
   - 흐름장(flow field) 위를 도는 미세 입자 + 잔상
   - 4초 들숨 / 4초 날숨의 호흡 리듬
   - 커서가 흐름을 밀고, 클릭하면 파동이 장 전체를 밀어낸다
   - 진입 연출 : 코어에서 퍼져 나와 자리를 잡는다
   - 스크롤하면 입자가 코어로 응축되며 사라진다
   - 외부 라이브러리 없음 / 화면 밖·탭 비활성·reduced-motion 이면 정지 */
(() => {
  const host = document.querySelector('[data-scene="care"]');
  if (!host) return;
  const trailCanvas = host.querySelector('.care-scene__trails');
  const lineCanvas = host.querySelector('.care-scene__canvas');
  const tctx = trailCanvas && trailCanvas.getContext('2d');
  const lctx = lineCanvas && lineCanvas.getContext('2d');
  if (!tctx || !lctx) return;

  const M = window.JeonginMotion;
  const nodeEls = [...host.querySelectorAll('.care-node')];
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fineQuery = window.matchMedia('(hover:hover) and (pointer:fine)');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  const VB = 600;
  const CORE = { x: 300, y: 312 };
  const PATHS = [
    { p0: [126, 182], c1: [192, 196], c2: [198, 300] },  // 몸
    { p0: [474, 160], c1: [414, 178], c2: [404, 268] },  // 마음
    { p0: [296, 498], c1: [290, 436], c2: [332, 386] }   // 관계
  ];
  const SAGE = '94,131,110';
  const WARM = '189,127,95';
  const INK = '47,92,75';

  let size = 600, scale = 1, dpr = 1;
  let time = 0, last = 0, raf = 0, running = false;
  let coreEnergy = 0, reveal = 0, condense = 0;
  const pointer = { x: 300, y: 312, tx: 300, ty: 312, amount: 0, ta: 0 };

  /* ---------- 입자 ---------- */
  let COUNT = 760;
  let px, py, vx, vy, pl, pseed;

  function spawn(i, fresh) {
    const lane = i % 3;
    const [ax, ay] = PATHS[lane].p0;
    const spread = fresh ? 150 : 86;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    px[i] = ax + Math.cos(a) * r;
    py[i] = ay + Math.sin(a) * r;
    vx[i] = 0;
    vy[i] = 0;
    pl[i] = 0.45 + Math.random() * 0.55;
  }

  function allocate() {
    const base = window.innerWidth < 620 ? 420 : window.innerWidth < 1100 ? 700 : 1000;
    COUNT = base;
    px = new Float32Array(COUNT); py = new Float32Array(COUNT);
    vx = new Float32Array(COUNT); vy = new Float32Array(COUNT);
    pl = new Float32Array(COUNT); pseed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) { spawn(i, true); pseed[i] = Math.random(); }
  }
  allocate();

  let signals = [];
  let ripples = [];
  let shocks = [];   /* 클릭이 장 전체를 미는 충격파 */

  const bezier = (path, t) => {
    const u = 1 - t;
    const [x0, y0] = path.p0, [x1, y1] = path.c1, [x2, y2] = path.c2;
    return {
      x: u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * CORE.x,
      y: u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * CORE.y
    };
  };

  const breath = () => M ? M.breath() : (Math.sin(time * (Math.PI / 4)) + 1) / 2;

  function ripple(x, y, strength) {
    if (reduceQuery.matches) return;
    ripples.push({ x, y, start: time, strength });
    if (ripples.length > 7) ripples.shift();
  }

  function transmit(i, strong) {
    if (reduceQuery.matches || !running) return;
    signals.push({ i, start: time, strong });
    if (signals.length > 9) signals.shift();
    if (strong) {
      ripple(PATHS[i].p0[0], PATHS[i].p0[1], 0.75);
      shocks.push({ x: PATHS[i].p0[0], y: PATHS[i].p0[1], start: time, power: 170 });
      nodeEls[i].classList.add('is-sending');
      setTimeout(() => nodeEls[i].classList.remove('is-sending'), 1100);
    }
  }

  /* ---------- 흐름장 ---------- */
  function step(delta) {
    const b = breath();
    const inward = (10 + b * 13) * (1 + condense * 5);
    const swirl = 15 + b * 7;
    const noiseAmp = 30 - condense * 18;
    const t = time;

    for (let i = 0; i < COUNT; i++) {
      let x = px[i], y = py[i];
      const dx = CORE.x - x, dy = CORE.y - y;
      const dist = Math.hypot(dx, dy) || 1;

      const n = Math.sin(x * 0.0115 + t * 0.21 + pseed[i] * 0.6)
              + Math.cos(y * 0.0132 - t * 0.17)
              + Math.sin((x + y) * 0.0068 + t * 0.11);
      const a = n * 1.95;

      let ax = Math.cos(a) * noiseAmp + (dx / dist) * inward + (-dy / dist) * swirl;
      let ay = Math.sin(a) * noiseAmp + (dy / dist) * inward + (dx / dist) * swirl;

      if (pointer.amount > 0.01) {
        const ox = x - pointer.x, oy = y - pointer.y;
        const od = Math.hypot(ox, oy) || 1;
        if (od < 165) {
          const push = (1 - od / 165) * 260 * pointer.amount;
          ax += (ox / od) * push;
          ay += (oy / od) * push;
        }
      }

      for (let s = 0; s < shocks.length; s++) {
        const sh = shocks[s];
        const age = t - sh.start;
        const ring = age * 330;
        const ox = x - sh.x, oy = y - sh.y;
        const od = Math.hypot(ox, oy) || 1;
        const band = Math.exp(-Math.pow((od - ring) / 60, 2)) * Math.max(0, 1 - age / 1.5);
        if (band > 0.01) {
          ax += (ox / od) * sh.power * band;
          ay += (oy / od) * sh.power * band;
        }
      }

      vx[i] = (vx[i] + ax * delta) * 0.9;
      vy[i] = (vy[i] + ay * delta) * 0.9;
      const sp = Math.hypot(vx[i], vy[i]);
      if (sp > 98) { vx[i] = vx[i] / sp * 98; vy[i] = vy[i] / sp * 98; }
      x += vx[i] * delta;
      y += vy[i] * delta;
      px[i] = x; py[i] = y;

      if (dist < 15 || x < -70 || x > VB + 70 || y < -70 || y > VB + 70) spawn(i, false);
    }
  }

  function drawParticles(delta) {
    /* 잔상 : 지우지 않고 조금씩 투명하게 깎아낸다 */
    tctx.setTransform(scale, 0, 0, scale, 0, 0);
    tctx.globalCompositeOperation = 'destination-out';
    tctx.fillStyle = `rgba(0,0,0,${running ? 1 - Math.exp(-delta * 3.6) : 1})`;
    tctx.fillRect(0, 0, VB, VB);
    tctx.globalCompositeOperation = 'source-over';

    const show = reveal * (1 - condense * 0.85);
    if (show < 0.02) return;
    const grain = size < 430 ? 0.62 : size < 540 ? 0.82 : 1;

    for (let i = 0; i < COUNT; i++) {
      const x = px[i], y = py[i];
      const dist = Math.hypot(CORE.x - x, CORE.y - y);
      const warmth = clamp(1 - dist / 215, 0, 1);
      const speed = Math.min(1, Math.hypot(vx[i], vy[i]) / 90);
      const alpha = (0.1 + pl[i] * 0.26 + speed * 0.2) * show * (0.68 + grain * 0.32);
      tctx.fillStyle = warmth > 0.42
        ? `rgba(${WARM},${alpha * (0.6 + warmth * 0.7)})`
        : `rgba(79,120,98,${alpha})`;
      const r = (0.55 + pl[i] * 0.95 + warmth * 0.5) * grain;
      tctx.fillRect(x - r / 2, y - r / 2, r, r);
    }
  }

  /* ---------- 구조 ---------- */
  function drawStructure(delta) {
    lctx.setTransform(scale, 0, 0, scale, 0, 0);
    lctx.clearRect(0, 0, VB, VB);
    const show = reveal * (1 - condense * 0.9);
    if (show < 0.02) return;
    lctx.globalAlpha = show;

    const b = breath();

    /* 중심의 빛 */
    const gr = 138 + b * 14 + coreEnergy * 22 - condense * 30;
    const g = lctx.createRadialGradient(CORE.x, CORE.y, 8, CORE.x, CORE.y, Math.max(20, gr));
    g.addColorStop(0, `rgba(${WARM},${0.24 + coreEnergy * 0.26 + condense * 0.2})`);
    g.addColorStop(0.42, `rgba(${SAGE},${0.16 + coreEnergy * 0.1})`);
    g.addColorStop(1, 'rgba(234,216,185,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(CORE.x, CORE.y, Math.max(20, gr), 0, Math.PI * 2);
    lctx.fill();

    /* 호흡하는 궤도 */
    lctx.save();
    lctx.translate(CORE.x, CORE.y);
    lctx.rotate(-0.42 + Math.sin(time * 0.055) * 0.06);
    const wob = (b - 0.5) * 16;
    [[232, 186, 0.26, []], [214, 205, 0.17, [1.5, 7]], [192, 220, 0.2, [1.5, 5]], [164, 236, 0.13, [1.5, 8]]]
      .forEach(([rx, ry, alpha, dash], k) => {
        lctx.beginPath();
        lctx.setLineDash(dash);
        lctx.lineWidth = 1;
        lctx.strokeStyle = `rgba(${SAGE},${alpha + coreEnergy * 0.07})`;
        const grow = 1 - condense * 0.25;
        lctx.ellipse(0, 0, (rx + (k % 2 ? -wob : wob)) * grow, (ry - wob * 0.5) * grow, 0, 0, Math.PI * 2);
        lctx.stroke();
      });
    lctx.setLineDash([]);
    lctx.restore();

    /* 세 갈래의 주된 흐름 : 점선이 중심을 향해 흐른다 */
    const offset = (time * 46) % 22;
    PATHS.forEach(path => {
      const [x0, y0] = path.p0;
      const near = Math.max(0, 1 - Math.hypot(pointer.x - x0, pointer.y - y0) / 230) * pointer.amount;
      const grad = lctx.createLinearGradient(x0, y0, CORE.x, CORE.y);
      grad.addColorStop(0, `rgba(${SAGE},${0.16 + near * 0.22})`);
      grad.addColorStop(0.6, `rgba(${SAGE},${0.4 + near * 0.3})`);
      grad.addColorStop(1, `rgba(${WARM},${0.62 + near * 0.3})`);
      lctx.beginPath();
      lctx.strokeStyle = grad;
      lctx.lineWidth = 1.3 + near;
      lctx.setLineDash([8, 14]);
      lctx.lineDashOffset = -offset;
      lctx.moveTo(x0, y0);
      lctx.bezierCurveTo(path.c1[0], path.c1[1], path.c2[0], path.c2[1], CORE.x, CORE.y);
      lctx.stroke();
      lctx.setLineDash([]);
    });

    /* 파동 */
    ripples = ripples.filter(w => {
      const age = (time - w.start) / 2.3;
      if (age >= 1) return false;
      lctx.beginPath();
      lctx.strokeStyle = `rgba(${WARM},${Math.pow(1 - age, 2) * 0.4 * w.strength})`;
      lctx.lineWidth = 1.2;
      lctx.arc(w.x, w.y, 10 + (1 - Math.pow(1 - age, 2.2)) * 215, 0, Math.PI * 2);
      lctx.stroke();
      return true;
    });

    /* 신호 */
    signals = signals.filter(signal => {
      const p = (time - signal.start) / (signal.strong ? 1 : 1.25);
      for (let j = 0; j < 7; j++) {
        const t = p - j * 0.03;
        if (t < 0 || t > 1) continue;
        const pt = bezier(PATHS[signal.i], t);
        const a = (1 - j / 8) * Math.min(1, t * 6) * (signal.strong ? 1 : 0.6);
        lctx.beginPath();
        lctx.fillStyle = j === 0 ? `rgba(255,253,248,${a})` : `rgba(${WARM},${a * 0.85})`;
        lctx.arc(pt.x, pt.y, j === 0 ? 3.4 : 2.6 - j * 0.24, 0, Math.PI * 2);
        lctx.fill();
        if (j === 0) {
          lctx.beginPath();
          lctx.strokeStyle = `rgba(${WARM},${a * 0.55})`;
          lctx.lineWidth = 1.4;
          lctx.arc(pt.x, pt.y, 5.8, 0, Math.PI * 2);
          lctx.stroke();
        }
      }
      if (p >= 1 && !signal.done) {
        signal.done = true;
        coreEnergy = Math.min(1, coreEnergy + (signal.strong ? 0.95 : 0.45));
        ripple(CORE.x, CORE.y, signal.strong ? 1 : 0.5);
      }
      return p < 1.25;
    });

    lctx.globalAlpha = 1;
  }

  /* ---------- 루프 ---------- */
  function frame(delta) {
    time += delta;
    coreEnergy = Math.max(0, coreEnergy - delta * 0.55);
    shocks = shocks.filter(s => time - s.start < 1.5);

    const blend = running ? 1 - Math.exp(-delta * 6) : 1;
    pointer.x += (pointer.tx - pointer.x) * blend;
    pointer.y += (pointer.ty - pointer.y) * blend;
    pointer.amount += (pointer.ta - pointer.amount) * blend;

    reveal = reduceQuery.matches ? 1 : Math.min(1, reveal + delta * 0.72);

    if (running) step(delta);
    drawParticles(delta);
    drawStructure(delta);

    host.style.setProperty('--core-energy', coreEnergy.toFixed(3));
    const tilt = pointer.amount * 8;
    host.style.setProperty('--tilt-x', `${(-(pointer.x - 300) / 300 * tilt).toFixed(2)}px`);
    host.style.setProperty('--tilt-y', `${(-(pointer.y - 312) / 300 * tilt).toFixed(2)}px`);
  }

  function resize() {
    const rect = host.getBoundingClientRect();
    if (!rect.width) return;
    size = rect.width;
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    [trailCanvas, lineCanvas].forEach(c => {
      c.width = Math.round(size * dpr);
      c.height = Math.round(size * dpr);
      c.style.width = c.style.height = '100%';
    });
    scale = (size * dpr) / VB;
    if (!running) frame(0);
  }

  function tick(now) {
    if (!running) return;
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    frame(delta);
    raf = requestAnimationFrame(tick);
  }

  let visible = false;
  function sync() {
    const should = visible && !document.hidden && !reduceQuery.matches;
    if (should === running) return;
    running = should;
    cancelAnimationFrame(raf);
    last = 0;
    if (running) { host.classList.remove('is-paused'); raf = requestAnimationFrame(tick); }
    else {
      host.classList.add('is-paused');
      signals = []; ripples = []; shocks = [];
      nodeEls.forEach(n => n.classList.remove('is-sending'));
      frame(0);
    }
  }

  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0 }).observe(host);
  document.addEventListener('visibilitychange', sync);
  reduceQuery.addEventListener('change', () => { reveal = 1; sync(); });

  /* 스크롤하면 흩어져 있던 것이 중심으로 응축된다 */
  let scrollPending = false;
  const onScroll = () => {
    if (scrollPending) return;
    scrollPending = true;
    requestAnimationFrame(() => {
      const r = host.getBoundingClientRect();
      condense = clamp(-r.top / Math.max(1, r.height * 0.85), 0, 1);
      scrollPending = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  host.addEventListener('pointermove', event => {
    if (!fineQuery.matches || event.pointerType === 'touch' || !running) return;
    const r = host.getBoundingClientRect();
    pointer.tx = (event.clientX - r.left) / r.width * VB;
    pointer.ty = (event.clientY - r.top) / r.height * VB;
    pointer.ta = 1;
  }, { passive: true });
  host.addEventListener('pointerleave', () => { pointer.ta = 0; pointer.tx = CORE.x; pointer.ty = CORE.y; });

  host.addEventListener('click', event => {
    if (event.target.closest('.care-node')) return;
    const r = host.getBoundingClientRect();
    const x = (event.clientX - r.left) / r.width * VB;
    const y = (event.clientY - r.top) / r.height * VB;
    ripple(x, y, 0.9);
    shocks.push({ x, y, start: time, power: 200 });
  });

  let lastHover = -1;
  nodeEls.forEach((el, i) => {
    el.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && lastHover !== i) { lastHover = i; transmit(i, false); }
    });
    el.addEventListener('pointerleave', () => { if (lastHover === i) lastHover = -1; });
    el.addEventListener('focus', () => transmit(i, false));
    el.addEventListener('click', () => transmit(i, true));
  });

  /* 아무도 건드리지 않아도 숨 쉬듯 신호가 모인다 */
  let turn = 0;
  setInterval(() => {
    if (!running || signals.length > 3) return;
    transmit(turn % 3, false);
    turn += 1;
  }, 3200);

  host.classList.add('is-live');
  resize();
  sync();
})();
