/* 정인 히어로 — 몸 · 마음 · 관계를 함께 봅니다
   세 가지 색의 입자가 각자의 자리에서 끊임없이 흘러 들어와
   한 사람(정인 상징)의 형상을 이루고, 그 안에서 서로를 가로지르며 돈다.
   형상은 흩어지지 않는다. 변화는 늘 '더 또렷해지는' 방향으로만 일어난다.
   three.js (MIT, assets/vendor) 외 외부 의존성 없음. */

const NODE_WORLD = [
  [-0.95, 0.72],   // 몸
  [0.95, 0.72],    // 마음
  [0.0, -0.95]     // 관계
];
/* .care-scene__stage 는 .care-scene 보다 inset:-8% -2% -14% 만큼 넓다.
   투영 좌표(스테이지 기준)를 라벨이 쓰는 scene 기준 퍼센트로 옮긴다. */
const STAGE_TO_SCENE_X = (v) => v * 1.04 - 2;
const STAGE_TO_SCENE_Y = (v) => v * 1.22 - 8;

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
  camera.position.set(0, 0.05, 4.55);
  camera.lookAt(0, 0.05, 0);

  const small = window.innerWidth < 760;
  const COUNT = small ? 11000 : window.innerWidth < 1200 ? 18000 : 26000;

  /* ---------- 상징을 이루는 자리 ---------- */
  const home = new Float32Array(COUNT * 3);
  const node = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  const layers = new Float32Array(COUNT);

  let pts = null;
  try {
    pts = await sampleSymbol(options.symbolUrl || 'assets/jeongin-symbol.svg');
    if (pts.length < 400) pts = null;
  } catch { pts = null; }

  const H = 1.38, centerY = 0.30;
  if (pts) {
    let uMin = 1, uMax = 0, vMin = 1, vMax = 0;
    for (const p of pts) {
      if (p.u < uMin) uMin = p.u; if (p.u > uMax) uMax = p.u;
      if (p.v < vMin) vMin = p.v; if (p.v > vMax) vMax = p.v;
    }
    const uMid = (uMin + uMax) / 2;
    const k = H / ((vMax - vMin) || 1);
    const yMid = centerY + H / 2;
    for (let i = 0; i < COUNT; i++) {
      const p = pts[(Math.random() * pts.length) | 0];
      home[i * 3] = (p.u - uMid) * k * p.aspect;
      home[i * 3 + 1] = yMid - (p.v - vMin) * k;
      home[i * 3 + 2] = (Math.random() - 0.5) * 0.12;
      colors[i * 3] = p.r; colors[i * 3 + 1] = p.g; colors[i * 3 + 2] = p.b;
    }
  } else {
    for (let i = 0; i < COUNT; i++) {
      const a = (i / COUNT) * Math.PI * 2 * 3;
      const rr = 0.78 + 0.2 * Math.sin(a * 3);
      home[i * 3] = Math.cos(a) * rr;
      home[i * 3 + 1] = centerY + Math.sin(a) * rr * 0.9;
      home[i * 3 + 2] = Math.sin(a * 2) * 0.14;
      colors[i * 3] = 0.3; colors[i * 3 + 1] = 0.45; colors[i * 3 + 2] = 0.37;
    }
  }

  /* 세 가지는 형상의 한 부분씩이 아니라 전체에 고루 섞여 있다 */
  for (let i = 0; i < COUNT; i++) {
    const k = i % 3;
    layers[i] = k;
    node[i * 3] = NODE_WORLD[k][0];
    node[i * 3 + 1] = NODE_WORLD[k][1];
    node[i * 3 + 2] = 0;
    seeds[i] = Math.random();
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(home, 3));
  geometry.setAttribute('aNode', new T.BufferAttribute(node, 3));
  geometry.setAttribute('aColor', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));
  geometry.setAttribute('aLayer', new T.BufferAttribute(layers, 1));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0), 4);

  const uniforms = {
    uTime: { value: 0 },
    uReveal: { value: reduced ? 1 : 0 },
    uHot: { value: new T.Vector3(0, 0, 0) },
    uSettle: { value: 0 },
    uFade: { value: 1 },
    uPixel: { value: renderer.getPixelRatio() },
    uSize: { value: small ? 1.3 : 1.65 }
  };

  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.NormalBlending,
    vertexShader: `
      attribute vec3 aNode; attribute vec3 aColor; attribute float aSeed; attribute float aLayer;
      uniform float uTime, uReveal, uSettle, uFade, uPixel, uSize;
      uniform vec3 uHot;
      varying vec3 vColor; varying float vAlpha;

      void main(){
        float lay = aLayer;
        float hot = mix(mix(uHot.x, uHot.y, step(0.5, lay)), uHot.z, step(1.5, lay));
        vec3 h = position;

        /* 일부는 늘 자기 자리에서 형상 쪽으로 흘러 들어오는 중이다 */
        float isStream = step(0.965, aSeed);
        float sp = 0.17 + fract(aSeed * 53.0) * 0.11 + hot * 0.16;
        float t = fract(uTime * sp + aSeed * 11.0);
        float te = t * t * (3.0 - 2.0 * t);
        vec3 mid = mix(aNode, h, 0.5);
        mid += vec3(-(h.y - aNode.y), (h.x - aNode.x), 0.0) * 0.2;
        vec3 travel = mix(mix(aNode, mid, te), mix(mid, h, te), te);
        float streamA = isStream * pow(sin(te * 3.14159), 0.6);

        vec3 p = mix(h, travel, isStream);

        /* 형상 안에서 세 가지가 서로를 가로지르며 돈다 */
        float circ = 0.5 + 0.5 * sin(uTime * 0.85 - length(h.xy) * 2.1 + lay * 2.094);
        p += normalize(h + vec3(0.0, 0.0, 0.001)) * (0.004 + circ * 0.006);

        /* 처음에는 각자의 자리에서 날아와 형상을 완성한다 */
        float born = smoothstep(aSeed * 0.3, aSeed * 0.3 + 0.7, uReveal);
        p = mix(aNode, p, born);

        /* 스크롤하면 흩어지지 않고 더 조밀하게 모이며 사라진다 */
        p = mix(p, vec3(0.0, 0.30, 0.0), uSettle * 0.4);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        vec3 c0 = vec3(0.80, 0.60, 0.36);
        vec3 c1 = vec3(0.45, 0.61, 0.50);
        vec3 c2 = vec3(0.17, 0.34, 0.27);
        vec3 mine = mix(mix(c0, c1, step(0.5, lay)), c2, step(1.5, lay));
        vColor = mix(aColor, mine, 0.26 + hot * 0.42);

        float a = 0.42 + circ * 0.2 + streamA * 0.55 + hot * 0.28;
        vAlpha = a * born * uFade * (1.0 - uSettle * 0.95);

        gl_PointSize = (uSize + aSeed * 0.5 + streamA * 1.5 + hot * 0.5)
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

  /* ---------- 라벨 자리는 노드의 실제 투영 위치 ---------- */
  function projectSources() {
    const v = new T.Vector3();
    return NODE_WORLD.map(([x, y]) => {
      v.set(x, y, 0).project(camera);
      return {
        x: Math.min(80, Math.max(20, STAGE_TO_SCENE_X((v.x * 0.5 + 0.5) * 100))),
        y: Math.min(93, Math.max(7, STAGE_TO_SCENE_Y((-v.y * 0.5 + 0.5) * 100)))
      };
    });
  }

  function resize() {
    const rect = mount.getBoundingClientRect();
    if (!rect.width) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / Math.max(1, rect.height);
    camera.updateProjectionMatrix();
    uniforms.uPixel.value = renderer.getPixelRatio();
    api.sourcePositions = projectSources();
  }

  let elapsed = 0;
  const hot = [0, 0, 0];
  const held = [false, false, false];

  const api = {
    resize,
    sourcePositions: [],
    /* 머무는 동안 그 가지가 형상 안으로 들어가는 길이 또렷해진다 */
    hold(index, on) { if (index >= 0 && index < 3) held[index] = !!on; },
    pulse(index) { if (index >= 0 && index < 3) hot[index] = 1; },
    point() {},
    splash() {},
    trigger() {},
    render(delta, state) {
      elapsed += delta;
      uniforms.uTime.value = elapsed;
      uniforms.uReveal.value = reduced ? 1 : Math.min(1, uniforms.uReveal.value + delta * 0.55);
      const settle = state && state.condense ? state.condense : 0;
      uniforms.uSettle.value = settle;

      for (let i = 0; i < 3; i++) {
        const target = held[i] ? 1 : 0;
        hot[i] += (target - hot[i]) * Math.min(1, delta * 4.5);
      }
      uniforms.uHot.value.set(hot[0], hot[1], hot[2]);

      points.rotation.y = Math.sin(elapsed * 0.09) * 0.035 + (state ? state.tilt * 0.09 : 0);
      points.rotation.x = Math.sin(elapsed * 0.07) * 0.018;

      renderer.render(scene, camera);
      return uniforms.uReveal.value;
    },
    dispose() { geometry.dispose(); material.dispose(); renderer.dispose(); canvas.remove(); },
    canvas
  };

  resize();
  return api;
}

/* SVG를 한 번 래스터라이즈해 불투명 픽셀만 추려낸다 */
async function sampleSymbol(url) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('symbol fetch failed');
  let text = await res.text();
  const W = 420, H = 444;
  text = text.replace('<svg ', `<svg width="${W}" height="${H}" `);
  const blob = new Blob([text], { type: 'image/svg+xml' });
  const href = URL.createObjectURL(blob);
  try {
    const img = new Image();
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
    URL.revokeObjectURL(href);
  }
}
