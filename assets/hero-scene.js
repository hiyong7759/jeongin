/* 정인 히어로 컨트롤러
   WebGL이 되면 수면·상징 장면(hero-field.js)을, 안 되면 2D 장면(hero-scene-fallback.js)을 띄운다. */
(() => {
  const host = document.querySelector('[data-scene="care"]');
  if (!host) return;
  const mount = host.querySelector('.care-scene__stage');
  const nodeEls = [...host.querySelectorAll('.care-node')];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine = window.matchMedia('(hover:hover) and (pointer:fine)');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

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
  let condense = 0, morph = 0;
  const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, a: 0, ta: 0 };

  function placeNodes() {
    if (!field || !field.sourcePositions) return;
    field.sourcePositions.forEach((p, i) => {
      if (!nodeEls[i]) return;
      nodeEls[i].style.setProperty('--nx', p.x.toFixed(2) + '%');
      nodeEls[i].style.setProperty('--ny', p.y.toFixed(2) + '%');
    });
  }

  function frame(delta) {
    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-delta * 6));
    pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-delta * 6));
    pointer.a += (pointer.ta - pointer.a) * (1 - Math.exp(-delta * 4));
    field.point(pointer.x, pointer.y, pointer.a);

    morph = field.render(delta, { condense, tilt: (pointer.x - 0.5) * pointer.a });
    host.style.setProperty('--morph', morph.toFixed(3));
    const tilt = pointer.a * 7;
    host.style.setProperty('--tilt-x', `${(-(pointer.x - 0.5) * 2 * tilt).toFixed(2)}px`);
    host.style.setProperty('--tilt-y', `${(-(pointer.y - 0.5) * 2 * tilt).toFixed(2)}px`);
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
    if (should && field) field.trigger();   /* 다시 보이면 상승부터 */
    running = should;
    cancelAnimationFrame(raf);
    last = 0;
    host.classList.toggle('is-paused', !running);
    if (running) raf = requestAnimationFrame(tick);
    else if (field) frame(0);
  }

  function bind() {
    new ResizeObserver(() => { field.resize(); placeNodes(); }).observe(host);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0 }).observe(host);
    document.addEventListener('visibilitychange', sync);

    host.addEventListener('pointermove', event => {
      if (!fine.matches || event.pointerType === 'touch' || !running) return;
      const r = host.getBoundingClientRect();
      pointer.tx = clamp((event.clientX - r.left) / r.width, 0, 1);
      pointer.ty = clamp((event.clientY - r.top) / r.height, 0, 1);
      pointer.ta = 1;
    }, { passive: true });
    host.addEventListener('pointerleave', () => { pointer.ta = 0; pointer.tx = 0.5; pointer.ty = 0.5; });

    host.addEventListener('click', event => {
      if (event.target.closest('.care-node')) return;
      const r = host.getBoundingClientRect();
      field.splash(clamp((event.clientX - r.left) / r.width, 0, 1), clamp((event.clientY - r.top) / r.height, 0, 1), 1.5);
    });

    nodeEls.forEach((el, i) => {
      const on = () => { field.hold(i, true); el.classList.add('is-ringing'); };
      const off = () => { field.hold(i, false); el.classList.remove('is-ringing'); };
      el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') on(); });
      el.addEventListener('pointerleave', off);
      el.addEventListener('focus', on);
      el.addEventListener('blur', off);
      el.addEventListener('click', () => {
        field.pulse(i, 1.7);
        field.trigger();
        el.classList.add('is-sending');
        setTimeout(() => el.classList.remove('is-sending'), 1000);
      });
    });

    let pending = false;
    const onScroll = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        const r = host.getBoundingClientRect();
        condense = clamp(-r.top / Math.max(1, r.height * 0.9), 0, 1);
        pending = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  import('./hero-field.js')
    .then(mod => mod.createField(host, mount, { reduced: reduce.matches }))
    .then(f => {
      field = f;
      host.classList.add('is-webgl');
      placeNodes();
      bind();
      visible = true;
      sync();
    })
    .catch(err => {
      if (window.console && console.warn) console.warn('hero field unavailable:', err && err.message);
      fallback();
    });
})();
