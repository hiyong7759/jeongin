/* 정인 섹션 장면 — 히어로와 같은 입자 엔진을 쓰되, 섹션마다 다른 동사를 그린다.
   self  (04) : 한 사람 → 그 안의 마음 → 둘러싼 관계. 사람에게서 뻗어 나오기만 한다.
   unify (05) : 아홉 갈래의 세부가 여러 각도에서 모여 정인 상징 하나가 된다.
   trail (11) : 세 걸음의 머리선이 차례로 그어지고, 나란히 설 때는 사이가 이어져 한 줄기 길이 된다.
   흩어지는 연출은 어디에도 없다. three.js (MIT, assets/vendor) 외 의존성 없음. */

const EARTH = [0.80, 0.60, 0.36];
const SAGE  = [0.45, 0.61, 0.50];
const GREEN = [0.17, 0.34, 0.27];
const CORAL = [0.80, 0.47, 0.36];

/* 사람 한 명 — 머리(원) + 어깨(위로 볼록한 반원).
   윤곽에 입자를 몰아 실루엣이 또렷하게 읽히도록 한다. 속은 비워, 안에 든 마음이 보인다. */
function bustPoint(rnd, cx, cy, s) {
  const edge = rnd() < 0.86;
  if (rnd() < 0.30) {
    const a = rnd() * Math.PI * 2;
    const R = 0.244 * s;
    const r = edge ? R * (0.955 + rnd() * 0.045) : R * 0.92 * Math.sqrt(rnd());
    return [cx + Math.cos(a) * r, cy + 0.2925 * s + Math.sin(a) * r];
  }
  const a = rnd() * Math.PI;
  const R = 0.4875 * s;
  const r = edge ? R * (0.962 + rnd() * 0.038) : R * 0.93 * Math.sqrt(rnd());
  return [cx + Math.cos(a) * r, cy - 0.536 * s + Math.sin(a) * r];
}

function heartPoint(rnd, cx, cy, s) {
  const t = rnd() * Math.PI * 2;
  const k = Math.sqrt(rnd());
  const x = Math.pow(Math.sin(t), 3) * 16 * k;
  const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * k;
  return [cx + x * s, cy + y * s];
}

function discPoint(rnd, cx, cy, r) {
  const a = rnd() * Math.PI * 2;
  const d = r * Math.sqrt(rnd());
  return [cx + Math.cos(a) * d, cy + Math.sin(a) * d];
}

export async function createFigure(mount, options = {}) {
  const T = await import('./vendor/three.module.min.js');
  const kind = options.kind === 'unify' ? 'unify'
    : options.kind === 'trail' ? 'trail' : 'self';

  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'low-power' })
    || canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('no webgl');

  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: false });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.9));
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'display:block;width:100%;height:100%';
  mount.appendChild(canvas);

  const scene = new T.Scene();
  const flat = kind !== 'self';
  const camera = flat
    ? new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
    : new T.PerspectiveCamera(42, 1, 0.1, 40);
  camera.position.set(0, 0, flat ? 10 : 2.2);
  camera.lookAt(0, 0, 0);

  const small = window.innerWidth < 760;
  /* 길은 가느다래서 같은 수를 뿌리면 뭉개진다 — 선 장면은 훨씬 적게 쓴다 */
  const COUNT = kind === 'trail'
    ? (small ? 7000 : 9000)
    : small ? 8000 : window.innerWidth < 1200 ? 13000 : 18000;

  const home = new Float32Array(COUNT * 3);
  const start = new Float32Array(COUNT * 3);
  const colA = new Float32Array(COUNT * 3);   // 출발 색
  const colB = new Float32Array(COUNT * 3);   // 도착 색
  const gate = new Float32Array(COUNT);
  const seeds = new Float32Array(COUNT);

  const rnd = Math.random;
  let relayout = null;
  let geometry = null;
  const put = (arr, i, v) => { arr[i * 3] = v[0]; arr[i * 3 + 1] = v[1]; arr[i * 3 + 2] = v[2] || 0; };

  if (kind === 'self') {
    /* 한 사람이 먼저 있고, 마음과 관계가 그 사람에게서 자라 나온다 */
    /* 그리는 순서 : 뒤에 설 사람들 → 본인 → 가슴의 마음 */
    const nSide = Math.round(COUNT * 0.21);
    const nBody = Math.round(COUNT * 0.38);
    for (let i = 0; i < COUNT; i++) {
      seeds[i] = rnd();
      let h, s, ca, cb, g;
      if (i < nSide * 2) {
        const right = i >= nSide;
        h = bustPoint(rnd, right ? 0.74 : -0.74, -0.06, 0.60);
        s = discPoint(rnd, 0, -0.30, 0.20);
        ca = SAGE; cb = SAGE; g = (right ? 0.60 : 0.56) + seeds[i] * 0.10;
      } else if (i < nSide * 2 + nBody) {
        h = bustPoint(rnd, 0, 0.06, 1);
        s = h; ca = GREEN; cb = GREEN; g = 0;
      } else {
        h = heartPoint(rnd, 0, -0.18, 0.0165);
        s = discPoint(rnd, 0, -0.18, 0.05);
        ca = CORAL; cb = CORAL; g = 0.26 + seeds[i] * 0.10;
      }
      put(home, i, [h[0], h[1], (rnd() - 0.5) * 0.07]);
      put(start, i, [s[0], s[1], (rnd() - 0.5) * 0.05]);
      put(colA, i, ca); put(colB, i, cb);
      gate[i] = g;
    }
  } else if (kind === 'trail') {
    /* 걸음마다 적힌 표시(STEP 01…)에서 입자가 일어나 그 걸음의 머리선을 긋는다.
       세 칸이 한 줄에 설 때는 칸 사이까지 이어 하나의 선이 된다. */
    const nLine = Math.round(COUNT * 0.86);
    const q   = new Float32Array(COUNT);   // 길 위의 자리(길이 비례) / 매듭 고르기
    const uu  = new Float32Array(COUNT);
    const off = new Float32Array(COUNT);   // 선에서 벗어난 정도
    const jx  = new Float32Array(COUNT);
    const jy  = new Float32Array(COUNT);
    /* 색은 끊어 쓰지 않는다 — 첫 걸음의 흙색에서 끝의 딥그린까지 한 줄로 번진다 */
    const FROM = [0.70, 0.45, 0.24];
    for (let i = 0; i < COUNT; i++) {
      seeds[i] = rnd(); q[i] = rnd(); uu[i] = rnd();
      off[i] = rnd() - 0.5;
      jx[i] = rnd() - 0.5; jy[i] = rnd() - 0.5;
    }

    relayout = () => {
      const L = options.layout && options.layout();
      if (!L || !L.strokes || !L.strokes.length || !L.origins || !L.origins.length) return;
      const S = L.strokes;
      const K = (L.knots && L.knots.length) ? L.knots : [{ x: S[0].a.x, y: S[0].a.y, t: 0 }];
      const no = L.origins.length;
      let total = 0;
      S.forEach(s => { total += s.len || 1; });
      for (let i = 0; i < COUNT; i++) {
        let t, hx, hy, si;
        if (i < nLine) {
          let d = q[i] * total, k = 0;
          while (k < S.length - 1 && d > (S[k].len || 1)) { d -= (S[k].len || 1); k++; }
          const s = S[k];
          const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
          const len = Math.hypot(dx, dy) || 1;
          const f = s.len ? Math.min(1, d / s.len) : 0;
          hx = s.a.x + dx * f + (-dy / len) * off[i] * (L.width || 3);
          hy = s.a.y + dy * f + (dx / len) * off[i] * (L.width || 3);
          t = s.t0 + (s.t1 - s.t0) * f;
          si = s.step || 0;
        } else {
          const k = K[Math.min(K.length - 1, (q[i] * K.length) | 0)];
          const a = uu[i] * Math.PI * 2;
          const rr = (L.knot || 8) * Math.sqrt(seeds[i]);
          hx = k.x + Math.cos(a) * rr;
          hy = k.y + Math.sin(a) * rr;
          t = k.t;
          si = k.step || 0;
        }
        home[i * 3] = hx; home[i * 3 + 1] = hy; home[i * 3 + 2] = 0;
        const oi = Math.min(no - 1, si);
        const o = L.origins[oi];
        start[i * 3] = o.x + jx[i] * (o.w || 60);
        start[i * 3 + 1] = o.y + jy[i] * (o.h || 14) * 0.8;
        start[i * 3 + 2] = 0;
        const m = t / 0.96;
        const c = [FROM[0] + (GREEN[0] - FROM[0]) * m,
                   FROM[1] + (GREEN[1] - FROM[1]) * m,
                   FROM[2] + (GREEN[2] - FROM[2]) * m];
        put(colA, i, c); put(colB, i, c);
        gate[i] = t * 0.70 + seeds[i] * 0.04;
      }
      if (geometry) {
        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.aStart.needsUpdate = true;
        geometry.attributes.aColA.needsUpdate = true;
        geometry.attributes.aColB.needsUpdate = true;
        geometry.attributes.aGate.needsUpdate = true;
      }
    };
  } else {
    /* 세부가 적힌 글줄 하나하나에서 입자가 일어나, 아래의 상징으로 모인다.
       출발점은 실제 글줄의 화면 좌표에서 읽는다 — 글과 그림이 한 몸이 되도록. */
    let pts = null;
    try {
      pts = await sampleSymbol(options.symbolUrl || 'assets/jeongin-symbol-512.webp');
      if (pts.length < 400) pts = null;
    } catch { pts = null; }

    let uMin = 1, uMax = 0, vMin = 1, vMax = 0;
    if (pts) {
      for (const p of pts) {
        if (p.u < uMin) uMin = p.u; if (p.u > uMax) uMax = p.u;
        if (p.v < vMin) vMin = p.v; if (p.v > vMax) vMax = p.v;
      }
    }
    const uMid = (uMin + uMax) / 2;
    const vSpan = (vMax - vMin) || 1;
    const TINTS = [EARTH, SAGE, GREEN];

    /* 정규화 좌표만 먼저 만들어 두고, 실제 픽셀 위치는 relayout() 에서 채운다 */
    const su = new Float32Array(COUNT);
    const sv = new Float32Array(COUNT);
    const jx = new Float32Array(COUNT);
    const jy = new Float32Array(COUNT);
    const cell = new Uint8Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      seeds[i] = rnd();
      if (pts) {
        const p = pts[(rnd() * pts.length) | 0];
        su[i] = (p.u - uMid) * p.aspect / vSpan;
        sv[i] = 0.5 - (p.v - vMin) / vSpan;
        put(colB, i, [p.r, p.g, p.b]);
      } else {
        const a = rnd() * Math.PI * 2, r = 0.4 * Math.sqrt(rnd());
        su[i] = Math.cos(a) * r; sv[i] = Math.sin(a) * r;
        put(colB, i, GREEN);
      }
      jx[i] = rnd() - 0.5;
      jy[i] = rnd() - 0.5;
      seedCell(i);
    }
    function seedCell(i) {
      const c = i % 9;
      cell[i] = c;
      /* 색은 열 단위로 — 몸은 흙색, 마음은 세이지, 관계는 딥그린 */
      put(colA, i, TINTS[(c / 3) | 0]);
      /* 열이 주인공이 된 직후, 그 열의 세 줄이 한 줄씩 일어난다 */
      const BASE = [0.09, 0.35, 0.61];
      gate[i] = BASE[(c / 3) | 0] + (c % 3) * 0.045 + seeds[i] * 0.03;
    }

    relayout = () => {
      const L = options.layout && options.layout();
      if (!L || !L.origins || L.origins.length < 1) return;
      const n = L.origins.length;
      for (let i = 0; i < COUNT; i++) {
        const o = L.origins[cell[i] % n];
        home[i * 3] = L.symbol.cx + su[i] * L.symbol.h;
        home[i * 3 + 1] = L.symbol.cy + sv[i] * L.symbol.h;
        home[i * 3 + 2] = 0;
        start[i * 3] = o.x + jx[i] * (o.w || 90);
        start[i * 3 + 1] = o.y + jy[i] * (o.h || 18) * 0.8;
        start[i * 3 + 2] = 0;
      }
      if (geometry) {
        geometry.attributes.position.needsUpdate = true;
        geometry.attributes.aStart.needsUpdate = true;
      }
    };
  }

  geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(home, 3));
  geometry.setAttribute('aStart', new T.BufferAttribute(start, 3));
  geometry.setAttribute('aColA', new T.BufferAttribute(colA, 3));
  geometry.setAttribute('aColB', new T.BufferAttribute(colB, 3));
  geometry.setAttribute('aGate', new T.BufferAttribute(gate, 1));
  geometry.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 1e4);
  if (relayout) relayout();

  const uniforms = {
    uTime: { value: 0 },
    uP: { value: 0 },
    uReveal: { value: 0 },
    uPixel: { value: renderer.getPixelRatio() },
    uSize: { value: kind === 'trail' ? 2.0 : flat ? (small ? 1.5 : 1.75) : (small ? 1.5 : 1.85) },
    uFlat: { value: flat ? 1 : 0 },
    uSpan: { value: 0.26 },
    /* 들어오는 길이 휘는 정도 — 선 장면은 글자를 덮지 않도록 거의 곧게 */
    uBow: { value: kind === 'trail' ? 0.05 : 0.22 }
  };

  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.NormalBlending,
    vertexShader: `
      attribute vec3 aStart; attribute vec3 aColA; attribute vec3 aColB;
      attribute float aGate; attribute float aSeed;
      uniform float uTime, uP, uReveal, uPixel, uSize, uSpan, uFlat, uBow;
      varying vec3 vColor; varying float vAlpha;
      void main(){
        float g = smoothstep(aGate, aGate + uSpan, uP);
        float born = smoothstep(aGate - 0.03, aGate + 0.12, uP);
        vec3 p = mix(aStart, position, g);

        /* 도착하기 전에도 가만히 있지 않는다 — 숨만 쉰다, 흩어지지 않는다 */
        vec2 d = position.xy - aStart.xy;
        vec2 dir = normalize(d + vec2(0.0001));
        float amp = mix(0.012, 2.4, uFlat);
        p.xy += dir * sin(uTime * 0.8 + aSeed * 6.283) * amp * (1.0 - g);
        /* 곧장 오지 않고 저마다 조금씩 휘어 들어온다 */
        p.xy += vec2(-dir.y, dir.x) * sin(3.14159 * g) * (aSeed - 0.5)
                * mix(0.16, uBow * length(d), uFlat);
        p.z += sin(uTime * 0.5 + aSeed * 6.283) * 0.015 * (1.0 - uFlat);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        vColor = mix(aColA, aColB, g);
        float join = 0.12 * (1.0 - abs(g - 0.5) * 2.0) * step(0.001, aGate);
        /* 글 위에 머무는 동안은 옅게, 모여들수록 또렷하게 */
        float ink = mix(1.0, 0.16 + 0.84 * smoothstep(0.0, 0.22, g), uFlat);
        vAlpha = (0.66 + join) * born * ink * uReveal;
        float base = (uSize + aSeed * 0.5 + join * 3.0) * uPixel;
        gl_PointSize = mix(base * min(1.5, 3.0 / max(0.5, -mv.z)), base, uFlat);
      }`,
    fragmentShader: `
      varying vec3 vColor; varying float vAlpha;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float r = dot(c, c);
        if(r > 0.25) discard;
        float a = (1.0 - smoothstep(0.02, 0.25, r)) * vAlpha;
        if(a < 0.004) discard;
        gl_FragColor = vec4(vColor, a);
      }`
  });

  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  function resize() {
    const rect = mount.getBoundingClientRect();
    if (!rect.width) return;
    renderer.setSize(rect.width, rect.height, false);
    if (flat) {
      camera.left = -rect.width / 2; camera.right = rect.width / 2;
      camera.top = rect.height / 2; camera.bottom = -rect.height / 2;
      if (relayout) relayout();
    } else {
      camera.aspect = rect.width / Math.max(1, rect.height);
    }
    camera.updateProjectionMatrix();
    uniforms.uPixel.value = renderer.getPixelRatio();
  }
  resize();

  let elapsed = 0;
  return {
    resize,
    render(delta, p) {
      elapsed += delta;
      uniforms.uTime.value = elapsed;
      uniforms.uP.value = p;
      uniforms.uReveal.value = Math.min(1, uniforms.uReveal.value + delta * 1.4);
      points.rotation.y = Math.sin(elapsed * 0.1) * 0.025;
      renderer.render(scene, camera);
    },
    dispose() { geometry.dispose(); material.dispose(); renderer.dispose(); canvas.remove(); }
  };
}

/* SVG를 한 번 래스터라이즈해 불투명 픽셀만 추려낸다 (히어로와 동일) */
async function sampleSymbol(url) {
  const W = 360, H = 380;
  /* SVG 는 크기를 넣어 다시 그려야 하고, 래스터 그림은 그대로 읽으면 된다 */
  const svg = /\.svg(\?|$)/.test(url);
  let href = url;
  if (svg) {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) throw new Error('symbol fetch failed');
    const text = (await res.text()).replace('<svg ', `<svg width="${W}" height="${H}" `);
    href = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  }
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = href;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, W, H);
    const data = g.getImageData(0, 0, W, H).data;
    const out = [];
    const aspect = W / H;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (data[i + 3] < 90) continue;
        const r = data[i] / 255, gg = data[i + 1] / 255, b = data[i + 2] / 255;
        if (r > 0.94 && gg > 0.94 && b > 0.94) continue;
        out.push({ u: x / W, v: y / H, aspect, r, g: gg, b });
      }
    }
    return out;
  } finally {
    if (svg) URL.revokeObjectURL(href);
  }
}
