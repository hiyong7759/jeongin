/* 정인 히어로 — 스크롤로 조립되는 상징
   처음에는 몸 · 마음 · 관계 세 조각이 따로 떠 있고,
   스크롤을 내릴수록 세 조각이 제자리를 찾아 정인 로고 하나로 합쳐진다.
   되올리면 그대로 되감긴다. 자동 재생 없음.
   three.js (MIT, assets/vendor) 외 외부 의존성 없음. */

const FRAG_OFFSET = [
  [-0.78, 0.18],   // 몸
  [0.78, 0.18],    // 마음
  [0.0, -0.62]     // 관계
];

/* 몸 · 마음 · 관계를 각각의 형상으로 그린다. 로고를 자르지 않는다.
   0 몸   : 한 사람
   1 마음 : 하트
   2 관계 : 함께 있는 세 사람 */
function personPoint(rnd, cx, cy, s) {
  const TAU = Math.PI * 2;
  if (rnd() < 0.34) {                       // 머리
    const a = rnd() * TAU;
    const r = 0.115 * s + (rnd() - 0.5) * 0.012;
    return [cx + Math.cos(a) * r, cy + 0.26 * s + Math.sin(a) * r];
  }
  const a = rnd() * Math.PI;                // 어깨 : 위로 볼록한 반원
  const r = 0.30 * s + (rnd() - 0.5) * 0.014;
  return [cx + Math.cos(a) * r, cy - 0.26 * s + Math.sin(a) * r];
}

function conceptPoint(kind, rnd) {
  if (kind === 0) return personPoint(rnd, 0, 0.02, 1);
  if (kind === 1) {                          // 하트
    const t = rnd() * Math.PI * 2;
    const x = Math.pow(Math.sin(t), 3) * 16;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const s = 0.030;
    return [x * s + (rnd() - 0.5) * 0.013, y * s + 0.18 + (rnd() - 0.5) * 0.013];
  }
  const which = (rnd() * 3) | 0;             // 세 사람
  const cx = (which - 1) * 0.27;
  const cy = which === 1 ? 0.05 : -0.01;
  return personPoint(rnd, cx, cy, which === 1 ? 0.76 : 0.66);
}

export async function createField(host, mount, options = {}) {
  const T = await import('./vendor/three.module.min.js');
  const reduced = !!options.reduced;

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
  const camera = new T.PerspectiveCamera(42, 1, 0.1, 40);
  camera.position.set(0, 0.16, 4.5);
  camera.lookAt(0, 0.16, 0);

  const small = window.innerWidth < 760;
  const COUNT = small ? 12000 : window.innerWidth < 1200 ? 19000 : 27000;

  const home = new Float32Array(COUNT * 3);
  const offset = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  const frags = new Float32Array(COUNT);

  let pts = null;
  try {
    pts = await sampleSymbol(options.symbolUrl || 'assets/jeongin-symbol-512.webp');
    if (pts.length < 400) pts = null;
  } catch { pts = null; }

  /* 작은 화면에서는 상징을 줄이고 위로 올려, 아래 글자와 겹치지 않게 한다 */
  const H = small ? 1.10 : 1.30;
  const centerY = small ? 0.42 : 0.26;
  const TWO_PI = Math.PI * 2;

  if (pts) {
    let uMin = 1, uMax = 0, vMin = 1, vMax = 0;
    for (const p of pts) {
      if (p.u < uMin) uMin = p.u; if (p.u > uMax) uMax = p.u;
      if (p.v < vMin) vMin = p.v; if (p.v > vMax) vMax = p.v;
    }
    const uMid = (uMin + uMax) / 2;
    const k = H / ((vMax - vMin) || 1);
    const yTop = centerY + H / 2;
    for (let i = 0; i < COUNT; i++) {
      const p = pts[(Math.random() * pts.length) | 0];
      home[i * 3] = (p.u - uMid) * k * p.aspect;
      home[i * 3 + 1] = yTop - (p.v - vMin) * k;
      home[i * 3 + 2] = (Math.random() - 0.5) * 0.1;
      colors[i * 3] = p.r; colors[i * 3 + 1] = p.g; colors[i * 3 + 2] = p.b;
    }
  } else {
    for (let i = 0; i < COUNT; i++) {
      const a = (i / COUNT) * TWO_PI * 3;
      const rr = 0.56 + 0.16 * Math.sin(a * 3);
      home[i * 3] = Math.cos(a) * rr;
      home[i * 3 + 1] = centerY + Math.sin(a) * rr * 0.95;
      home[i * 3 + 2] = Math.sin(a * 2) * 0.1;
      colors[i * 3] = 0.3; colors[i * 3 + 1] = 0.45; colors[i * 3 + 2] = 0.37;
    }
  }

  /* 입자는 세 형상 중 하나에서 출발해, 로고 전체로 고루 섞여 들어간다 */
  const rnd = Math.random;
  for (let i = 0; i < COUNT; i++) {
    const k = i % 3;
    frags[i] = k;
    const [sx, sy] = conceptPoint(k, rnd);
    offset[i * 3] = FRAG_OFFSET[k][0] + sx - home[i * 3];
    offset[i * 3 + 1] = FRAG_OFFSET[k][1] + centerY + sy - home[i * 3 + 1];
    offset[i * 3 + 2] = -home[i * 3 + 2] * 0.6;
    seeds[i] = rnd();
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(home, 3));
  geometry.setAttribute('aOffset', new T.BufferAttribute(offset, 3));
  geometry.setAttribute('aColor', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));
  geometry.setAttribute('aFrag', new T.BufferAttribute(frags, 1));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.2, 0), 4);

  const uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: 0 },
    uReveal: { value: reduced ? 1 : 0 },
    uHot: { value: new T.Vector3(0, 0, 0) },
    uFade: { value: 1 },
    uPixel: { value: renderer.getPixelRatio() },
    uSize: { value: small ? 1.3 : 1.62 }
  };

  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.NormalBlending,
    vertexShader: `
      attribute vec3 aOffset; attribute vec3 aColor; attribute float aSeed; attribute float aFrag;
      uniform float uTime, uAssemble, uReveal, uFade, uPixel, uSize;
      uniform vec3 uHot;
      varying vec3 vColor; varying float vAlpha;

      void main(){
        float f = aFrag;
        float hot = mix(mix(uHot.x, uHot.y, step(0.5, f)), uHot.z, step(1.5, f));

        /* 입자마다 조금씩 늦게 제자리를 찾는다 */
        float a = smoothstep(aSeed * 0.26, aSeed * 0.26 + 0.74, uAssemble);
        vec3 p = position + aOffset * (1.0 - a);

        /* 떨어져 있는 동안에도 각 조각은 숨 쉰다 */
        float idle = sin(uTime * 0.7 + f * 2.1) * 0.022 * (1.0 - a);
        p += normalize(aOffset + vec3(0.0, 0.0, 0.001)) * idle;
        p.z += sin(uTime * 0.5 + aSeed * 6.283) * 0.015;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        vec3 c0 = vec3(0.80, 0.60, 0.36);
        vec3 c1 = vec3(0.45, 0.61, 0.50);
        vec3 c2 = vec3(0.17, 0.34, 0.27);
        vec3 mine = mix(mix(c0, c1, step(0.5, f)), c2, step(1.5, f));
        /* 떨어져 있을 때는 각자의 색, 합쳐질수록 로고 본래의 색 */
        vColor = mix(mine, aColor, a * 0.78) + hot * 0.06;

        /* 합쳐지는 순간 가장 밝다 */
        float join = 0.1 * (1.0 - abs(a - 0.5) * 2.0);
        vAlpha = (0.46 + join + hot * 0.26) * uReveal * uFade;

        gl_PointSize = (uSize + aSeed * 0.5 + hot * 0.5 + join * 2.0)
                       * uPixel * min(1.5, 3.2 / max(0.5, -mv.z));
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
    camera.aspect = rect.width / Math.max(1, rect.height);
    camera.updateProjectionMatrix();
    uniforms.uPixel.value = renderer.getPixelRatio();
  }
  resize();

  let elapsed = 0;
  const hot = [0, 0, 0];
  const held = [false, false, false];

  return {
    resize,
    hold(index, on) { if (index >= 0 && index < 3) held[index] = !!on; },
    render(delta, state) {
      elapsed += delta;
      uniforms.uTime.value = elapsed;
      uniforms.uReveal.value = Math.min(1, uniforms.uReveal.value + delta * 1.1);
      uniforms.uAssemble.value = state ? state.assemble : 0;
      uniforms.uFade.value = state ? 1 - state.leave * 0.98 : 1;

      for (let i = 0; i < 3; i++) {
        hot[i] += ((held[i] ? 1 : 0) - hot[i]) * Math.min(1, delta * 4.5);
      }
      uniforms.uHot.value.set(hot[0], hot[1], hot[2]);

      points.rotation.y = Math.sin(elapsed * 0.09) * 0.03 + (state ? state.tilt * 0.08 : 0);
      renderer.render(scene, camera);
    },
    dispose() { geometry.dispose(); material.dispose(); renderer.dispose(); canvas.remove(); }
  };
}

/* SVG를 한 번 래스터라이즈해 불투명 픽셀만 추려낸다 */
async function sampleSymbol(url) {
  const W = 420, H = 444;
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
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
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
