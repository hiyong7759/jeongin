/* 정인 히어로 모션
   몸 · 마음 · 관계에서 출발한 흐름이 한 사람의 중심(통합건강)으로 모이는 장면.
   - 외부 라이브러리 없음 (canvas 2D)
   - 화면 밖 / 탭 비활성 / prefers-reduced-motion 일 때 멈춤
   - JS 미동작 시 인라인 SVG 정물이 그대로 노출됨 */
(() => {
  const host = document.querySelector('[data-scene="care"]');
  if (!host) return;
  const canvas = host.querySelector('.care-scene__canvas');
  const ctx = canvas && canvas.getContext('2d');
  if (!ctx) return;

  const nodeEls = [...host.querySelectorAll('.care-node')];
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fineQuery = window.matchMedia('(hover:hover) and (pointer:fine)');

  const VB = 600;                       // 내부 좌표계
  const CORE = { x: 300, y: 312 };
  const PATHS = [
    { p0: [126, 182], c1: [192, 196], c2: [198, 300] },  // 몸
    { p0: [474, 160], c1: [414, 178], c2: [404, 268] },  // 마음
    { p0: [296, 498], c1: [290, 436], c2: [332, 386] }   // 관계
  ];

  const INK = '47,92,75';     // --green
  const SAGE = '94,131,110';  // --green2 (선용으로 조금 더 진하게)
  const WARM = '189,127,95';  // --accent

  let size = 600, scale = 1, time = 0, last = 0, raf = 0, running = false;
  let coreEnergy = 0, breath = 0;
  let pointer = { x: 300, y: 312, amount: 0, tx: 300, ty: 312, ta: 0 };

  /* 각 흐름을 따라 끊임없이 중심으로 모이는 입자 */
  const streams = PATHS.map((path, i) => ({
    path,
    dots: Array.from({ length: 13 }, (_, j) => ({
      t: (j / 13 + i * 0.11) % 1,
      speed: 0.052 + (j % 5) * 0.004,
      size: 1.35 + (j % 4) * 0.48
    }))
  }));

  /* 주변을 떠다니는 미세한 빛 */
  const motes = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2;
    const r = 120 + ((i * 53) % 150);
    return { a, r, drift: 0.02 + (i % 7) * 0.004, phase: i * 1.37, size: 0.7 + (i % 3) * 0.45 };
  });

  let signals = [];   // 노드 → 중심으로 보내는 신호
  let ripples = [];   // 중심/노드에서 퍼지는 파동

  const bezier = (path, t) => {
    const u = 1 - t;
    const [x0, y0] = path.p0, [x1, y1] = path.c1, [x2, y2] = path.c2;
    return {
      x: u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * CORE.x,
      y: u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * CORE.y
    };
  };

  function ripple(x, y, strength) {
    if (reduceQuery.matches) return;
    ripples.push({ x, y, start: time, strength });
    if (ripples.length > 6) ripples.shift();
  }

  function transmit(i, strong) {
    if (reduceQuery.matches || !running) return;
    signals.push({ i, start: time, strong });
    if (signals.length > 9) signals.shift();
    if (strong) {
      ripple(PATHS[i].p0[0], PATHS[i].p0[1], 0.7);
      nodeEls[i].classList.add('is-sending');
      setTimeout(() => nodeEls[i].classList.remove('is-sending'), 1100);
    }
  }

  /* ---------- 그리기 ---------- */

  function drawOrbits() {
    const wobble = Math.sin(breath) * 6;
    ctx.save();
    ctx.translate(CORE.x, CORE.y);
    ctx.rotate(-0.42 + Math.sin(time * 0.06) * 0.05);
    const rings = [
      [232, 186, 0.30, []],
      [214, 205, 0.20, [1.5, 7]],
      [192, 220, 0.24, [1.5, 5]],
      [164, 236, 0.15, [1.5, 8]]
    ];
    rings.forEach(([rx, ry, alpha, dash], k) => {
      ctx.beginPath();
      ctx.setLineDash(dash);
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${SAGE},${alpha + coreEnergy * 0.08})`;
      ctx.ellipse(0, 0, rx + wobble * (k % 2 ? -0.5 : 1), ry - wobble * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawCoreGlow() {
    const r = 142 + Math.sin(breath) * 9 + coreEnergy * 20;
    const g = ctx.createRadialGradient(CORE.x, CORE.y, 8, CORE.x, CORE.y, r);
    g.addColorStop(0, `rgba(${WARM},${0.26 + coreEnergy * 0.24})`);
    g.addColorStop(0.42, `rgba(${SAGE},${0.17 + coreEnergy * 0.1})`);
    g.addColorStop(1, 'rgba(234,216,185,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(CORE.x, CORE.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPaths() {
    PATHS.forEach((path, i) => {
      const [x0, y0] = path.p0;
      const near = Math.max(0, 1 - Math.hypot(pointer.x - x0, pointer.y - y0) / 220) * pointer.amount;
      const grad = ctx.createLinearGradient(x0, y0, CORE.x, CORE.y);
      grad.addColorStop(0, `rgba(${SAGE},${0.20 + near * 0.22})`);
      grad.addColorStop(0.62, `rgba(${SAGE},${0.46 + near * 0.3})`);
      grad.addColorStop(1, `rgba(${WARM},${0.66 + near * 0.3})`);
      ctx.beginPath();
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.35 + near * 0.9;
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(path.c1[0], path.c1[1], path.c2[0], path.c2[1], CORE.x, CORE.y);
      ctx.stroke();
    });
  }

  function drawStreams(delta) {
    streams.forEach(stream => {
      stream.dots.forEach(dot => {
        if (running) {
          dot.t += dot.speed * delta * (1 + pointer.amount * 0.35);
          if (dot.t > 1) dot.t -= 1;
        }
        const p = bezier(stream.path, dot.t);
        const fade = Math.min(1, dot.t * 5) * Math.min(1, (1 - dot.t) * 6);
        const warmth = Math.pow(dot.t, 1.7);
        ctx.beginPath();
        ctx.fillStyle = warmth > 0.5
          ? `rgba(${WARM},${(0.34 + warmth * 0.5) * fade})`
          : `rgba(79,120,98,${(0.3 + 0.45 * (1 - warmth)) * fade})`;
        ctx.arc(p.x, p.y, dot.size * (0.85 + warmth * 0.5), 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function drawSignals() {
    signals = signals.filter(signal => {
      const progress = (time - signal.start) / (signal.strong ? 1.0 : 1.25);
      const path = PATHS[signal.i];
      for (let j = 0; j < 7; j++) {
        const t = progress - j * 0.03;
        if (t < 0 || t > 1) continue;
        const p = bezier(path, t);
        const a = (1 - j / 8) * Math.min(1, t * 6) * (signal.strong ? 1 : 0.6);
        ctx.beginPath();
        ctx.fillStyle = j === 0 ? `rgba(255,253,248,${a})` : `rgba(${WARM},${a * 0.85})`;
        ctx.arc(p.x, p.y, j === 0 ? 3.4 : 2.6 - j * 0.24, 0, Math.PI * 2);
        ctx.fill();
        if (j === 0) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(${WARM},${a * 0.55})`;
          ctx.lineWidth = 1.4;
          ctx.arc(p.x, p.y, 5.6, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      if (progress >= 1 && !signal.done) {
        signal.done = true;
        coreEnergy = Math.min(1, coreEnergy + (signal.strong ? 0.95 : 0.45));
        ripple(CORE.x, CORE.y, signal.strong ? 1 : 0.5);
      }
      return progress < 1.25;
    });
  }

  function drawRipples() {
    ripples = ripples.filter(w => {
      const age = (time - w.start) / 2.3;
      if (age >= 1) return false;
      const r = 10 + (1 - Math.pow(1 - age, 2.2)) * 215;
      ctx.beginPath();
      ctx.strokeStyle = `rgba(${WARM},${Math.pow(1 - age, 2) * 0.42 * w.strength})`;
      ctx.lineWidth = 1.2;
      ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
      ctx.stroke();
      return true;
    });
  }

  function drawMotes() {
    motes.forEach(m => {
      const a = m.a + time * m.drift;
      const r = m.r + Math.sin(time * 0.5 + m.phase) * 11;
      const x = CORE.x + Math.cos(a) * r * 1.03;
      const y = CORE.y + Math.sin(a) * r * 0.9;
      ctx.beginPath();
      ctx.fillStyle = `rgba(${INK},${0.14 + Math.abs(Math.sin(time * 0.6 + m.phase)) * 0.16})`;
      ctx.arc(x, y, m.size, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function render(delta) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, VB, VB);
    breath += delta * 0.62;
    coreEnergy = Math.max(0, coreEnergy - delta * 0.55);

    const blend = running ? 1 - Math.exp(-delta * 6) : 1;
    pointer.x += (pointer.tx - pointer.x) * blend;
    pointer.y += (pointer.ty - pointer.y) * blend;
    pointer.amount += (pointer.ta - pointer.amount) * blend;

    drawCoreGlow();
    drawOrbits();
    drawMotes();
    drawPaths();
    drawStreams(delta);
    drawRipples();
    drawSignals();

    host.style.setProperty('--core-energy', coreEnergy.toFixed(3));
    const tilt = pointer.amount * 7;
    host.style.setProperty('--tilt-x', `${(-(pointer.x - 300) / 300 * tilt).toFixed(2)}px`);
    host.style.setProperty('--tilt-y', `${(-(pointer.y - 312) / 300 * tilt).toFixed(2)}px`);
  }

  /* ---------- 생명주기 ---------- */

  function resize() {
    const rect = host.getBoundingClientRect();
    if (!rect.width) return;
    size = rect.width;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    canvas.style.width = canvas.style.height = '100%';
    scale = (size * dpr) / VB;
    if (!running) frameOnce();
  }

  function frameOnce() { render(0); }

  function tick(now) {
    if (!running) return;
    const delta = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    time += delta;
    render(delta);
    raf = requestAnimationFrame(tick);
  }

  let visible = false;
  function sync() {
    const should = visible && !document.hidden && !reduceQuery.matches;
    if (should === running) return;
    running = should;
    cancelAnimationFrame(raf);
    last = 0;
    if (running) {
      host.classList.remove('is-paused');
      raf = requestAnimationFrame(tick);
    } else {
      host.classList.add('is-paused');
      signals = [];
      ripples = [];
      nodeEls.forEach(n => n.classList.remove('is-sending'));
      frameOnce();
    }
  }

  new ResizeObserver(resize).observe(host);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0 })
    .observe(host);
  document.addEventListener('visibilitychange', sync);
  reduceQuery.addEventListener('change', sync);

  host.addEventListener('pointermove', event => {
    if (!fineQuery.matches || event.pointerType === 'touch' || !running) return;
    const r = host.getBoundingClientRect();
    pointer.tx = (event.clientX - r.left) / r.width * VB;
    pointer.ty = (event.clientY - r.top) / r.height * VB;
    pointer.ta = 1;
  }, { passive: true });
  host.addEventListener('pointerleave', () => {
    pointer.ta = 0; pointer.tx = CORE.x; pointer.ty = CORE.y;
  });

  let lastHover = -1;
  nodeEls.forEach((el, i) => {
    el.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && lastHover !== i) { lastHover = i; transmit(i, false); }
    });
    el.addEventListener('pointerleave', () => { if (lastHover === i) lastHover = -1; });
    el.addEventListener('focus', () => transmit(i, false));
    el.addEventListener('click', () => transmit(i, true));
  });

  /* 사람이 아무것도 하지 않아도 숨 쉬듯 신호가 모인다 */
  let turn = 0;
  setInterval(() => {
    if (!running || signals.length > 3) return;
    transmit(turn % 3, false);
    turn += 1;
  }, 2600);

  host.classList.add('is-live');
  resize();
  sync();
})();
