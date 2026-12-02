/* 정인 히어로 — 수면 위로 떠오르는 한 사람
   몸 · 마음 · 관계 세 지점에서 번진 파문이 가운데서 만나면,
   수면을 이루던 입자들이 떠올라 정인의 상징을 이루고, 다시 물로 돌아간다.
   three.js (MIT, assets/vendor) 외 외부 의존성 없음. */

const R = 1.56;                    // 수면 반경
const CYCLE = 16;                  // 한 호흡 주기(초)
const SOURCES = [                  // 몸 / 마음 / 관계 (수면 좌표 x,z)
  { x: -1.72, z: -1.05 },
  { x: 1.72, z: -1.05 },
  { x: 0.0, z: 1.78 }
];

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
  const camera = new T.PerspectiveCamera(44, 1, 0.1, 40);
  camera.position.set(0, 1.80, 4.90);
  camera.lookAt(0, 0.48, 0);

  const small = window.innerWidth < 760;
  const COUNT = small ? 7000 : window.innerWidth < 1200 ? 12000 : 17000;

  /* ---------- 수면 : 황금각 나선으로 고르게 뿌린 점 ---------- */
  const water = new Float32Array(COUNT * 3);
  const seeds = new Float32Array(COUNT);
  const GOLD = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < COUNT; i++) {
    const r = Math.sqrt((i + 0.5) / COUNT) * R;
    const a = i * GOLD;
    water[i * 3] = Math.cos(a) * r + (Math.random() - 0.5) * 0.012;
    water[i * 3 + 1] = 0;
    water[i * 3 + 2] = Math.sin(a) * r + (Math.random() - 0.5) * 0.012;
    seeds[i] = Math.random();
  }

  /* ---------- 상징 : SVG를 샘플링해 목표 좌표를 만든다 ---------- */
  const symbol = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  let hasSymbol = false;
  try {
    const pts = await sampleSymbol(options.symbolUrl || 'assets/jeongin-symbol.svg');
    if (pts.length > 400) {
      hasSymbol = true;
      const H = 1.34, baseY = 0.30;
      let uMin = 1, uMax = 0, vMin = 1, vMax = 0;
      for (const p of pts) {
        if (p.u < uMin) uMin = p.u; if (p.u > uMax) uMax = p.u;
        if (p.v < vMin) vMin = p.v; if (p.v > vMax) vMax = p.v;
      }
      const uMid = (uMin + uMax) / 2;
      const vSpan = (vMax - vMin) || 1;
      const k = H / vSpan;
      for (let i = 0; i < COUNT; i++) {
        const p = pts[(Math.random() * pts.length) | 0];
        symbol[i * 3] = (p.u - uMid) * k * p.aspect;
        symbol[i * 3 + 1] = baseY + (vMax - p.v) * k;
        symbol[i * 3 + 2] = (Math.random() - 0.5) * 0.1;
        colors[i * 3] = p.r; colors[i * 3 + 1] = p.g; colors[i * 3 + 2] = p.b;
      }
    }
  } catch { /* 상징 없이 수면만으로도 성립한다 */ }
  if (!hasSymbol) {
    /* 대비책 : 세 갈래가 꼬인 고리 */
    for (let i = 0; i < COUNT; i++) {
      const a = (i / COUNT) * Math.PI * 2 * 3;
      const rr = 0.92 + 0.2 * Math.sin(a * 3);
      symbol[i * 3] = Math.cos(a) * rr;
      symbol[i * 3 + 1] = 1.32 + Math.sin(a) * rr * 0.78;
      symbol[i * 3 + 2] = Math.sin(a * 2) * 0.16;
      colors[i * 3] = 0.29; colors[i * 3 + 1] = 0.44; colors[i * 3 + 2] = 0.36;
    }
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(water, 3));
  geometry.setAttribute('aSymbol', new T.BufferAttribute(symbol, 3));
  geometry.setAttribute('aColor', new T.BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new T.BufferAttribute(seeds, 1));
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 4);

  const BASE_AMP = 0.062;
  const srcData = [
    new T.Vector4(SOURCES[0].x, SOURCES[0].z, 0.0, BASE_AMP),
    new T.Vector4(SOURCES[1].x, SOURCES[1].z, 2.1, BASE_AMP),
    new T.Vector4(SOURCES[2].x, SOURCES[2].z, 4.2, BASE_AMP),
    new T.Vector4(0, 0, -90, 0)
  ];
  const amp = [BASE_AMP, BASE_AMP, BASE_AMP];

  const uniforms = {
    uTime: { value: 0 },
    uMorph: { value: 0 },
    uReveal: { value: reduced ? 1 : 0 },
    uSrc: { value: srcData },
    uPixel: { value: renderer.getPixelRatio() },
    uSize: { value: small ? 1.25 : 1.6 },
    uFade: { value: 1 }
  };

  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.NormalBlending,
    vertexShader: `
      #define R 1.56
      attribute vec3 aSymbol; attribute vec3 aColor; attribute float aSeed;
      uniform float uTime, uMorph, uReveal, uPixel, uSize, uFade;
      uniform vec4 uSrc[4];
      varying vec3 vColor; varying float vAlpha;

      float wave(vec2 q){
        float h = 0.0;
        for(int i = 0; i < 3; i++){
          vec4 s = uSrc[i];
          float d = distance(q, s.xy);
          h += sin(d * 6.6 - uTime * 2.05 + s.z) * exp(-d * 0.58) * s.w;
        }
        vec4 p = uSrc[3];
        float age = uTime - p.z;
        if(age > 0.0 && age < 6.0 && p.w > 0.0){
          float d = distance(q, p.xy);
          float front = age * 1.22;
          h += sin(d * 7.4 - age * 6.8) * exp(-pow((d - front) / 0.58, 2.0)) * exp(-age * 0.5) * p.w * 0.16;
        }
        h += sin(q.x * 1.5 + uTime * 0.42) * 0.016;
        h += sin(q.y * 1.8 - uTime * 0.36) * 0.014;
        return h;
      }

      void main(){
        vec3 wp = position;
        float h = wave(wp.xz);
        wp.y += h * 0.52;

        float m = smoothstep(aSeed * 0.34, aSeed * 0.34 + 0.66, uMorph) * step(aSeed, 0.66);
        vec3 p = mix(wp, aSymbol, m);

        float arc = sin(m * 3.14159);
        p.y += arc * (0.26 + aSeed * 0.46);
        p.x += sin(aSeed * 6.2831 + uTime * 0.7) * 0.15 * arc;
        p.z += cos(aSeed * 6.2831 + uTime * 0.7) * 0.15 * arc;

        float rise = 1.0 - smoothstep(aSeed * 0.3, aSeed * 0.3 + 0.7, uReveal);
        p.y -= rise * 0.85;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float crest = smoothstep(0.010, 0.072, abs(h));
        vec3 calm = vec3(0.47, 0.60, 0.53);
        vec3 lift = vec3(0.74, 0.50, 0.37);
        vec3 waterCol = mix(calm, lift, crest);
        vColor = mix(waterCol, aColor, m);

        float edge = 1.0 - smoothstep(R * 0.62, R * 0.99, length(position.xz));
        float base = 0.34 + crest * 0.46 + m * 0.3;
        vAlpha = base * mix(edge, 1.0, m) * (1.0 - rise) * uFade;

        gl_PointSize = (uSize + aSeed * 0.8 + crest * 0.9 + m * 0.5) * uPixel * min(1.35, 3.4 / max(0.5, -mv.z));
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

  /* ---------- 노드 자리를 먼저 정하고, 그 자리로 파문의 발생점을 역산한다 ---------- */
  const NODE_SPOTS = [ { u: 0.17, v: 0.44 }, { u: 0.83, v: 0.44 }, { u: 0.50, v: 0.82 } ];

  function planeHit(u, v) {
    const ndc = new T.Vector3(u * 2 - 1, 1 - v * 2, 0.5).unproject(camera);
    const dir = ndc.sub(camera.position);
    if (Math.abs(dir.y) < 1e-4) return null;
    const t = -camera.position.y / dir.y;
    if (t <= 0) return null;
    const hit = camera.position.clone().addScaledVector(dir, t);
    if (Math.hypot(hit.x, hit.z) > R * 0.96) return null;
    return hit;
  }

  function alignSources() {
    NODE_SPOTS.forEach((spot, i) => {
      const hit = planeHit(spot.u, spot.v);
      if (!hit) return;
      SOURCES[i].x = hit.x;
      SOURCES[i].z = hit.z;
      srcData[i].x = hit.x;
      srcData[i].y = hit.z;
    });
  }

  function projectSources() {
    return NODE_SPOTS.map(spot => ({ x: spot.u * 100, y: spot.v * 100 }));
  }

  function resize() {
    const rect = mount.getBoundingClientRect();
    if (!rect.width) return;
    renderer.setSize(rect.width, rect.height, false);
    camera.aspect = rect.width / Math.max(1, rect.height);
    camera.updateProjectionMatrix();
    uniforms.uPixel.value = renderer.getPixelRatio();
  }
  resize();
  alignSources();

  /* ---------- 흐름 ---------- */
  let elapsed = 0;
  let nextEmit = 0;
  let emitTurn = 0;

  function phaseMorph(t) {
    const p = (t % CYCLE) / CYCLE;
    if (p < 0.33) return 0;
    if (p < 0.45) return smoothstep01((p - 0.33) / 0.12);
    if (p < 0.71) return 1;
    if (p < 0.84) return 1 - smoothstep01((p - 0.71) / 0.13);
    return 0;
  }
  const smoothstep01 = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

  function emit(index, strength) {
    /* 세 지점은 늘 울리고 있다. 건드리면 잠시 크게 운다. */
    if (index >= 0 && index < 3) {
      amp[index] = Math.min(0.2, BASE_AMP + strength * 0.085);
      const p = srcData[3];
      p.x = srcData[index].x; p.y = srcData[index].y;
      p.z = elapsed; p.w = strength;
    }
  }

  const api = {
    resize() { resize(); alignSources(); },
    /* 노드를 건드리면 그 자리에서 파문이 인다 */
    pulse(index, strength = 1.25) {
      if (index >= 0 && index < 3) emit(index, strength);
    },
    /* 포인터는 네 번째 파문의 자리를 옮긴다 */
    point(u, v, strength) {
      if (strength <= 0) return;
      const hit = planeHit(Math.min(0.98, Math.max(0.02, u)), Math.min(0.98, Math.max(0.02, v)));
      if (!hit) return;
      const s = srcData[3];
      s.x = hit.x; s.y = hit.z; s.z = elapsed; s.w = strength;
    },
    sourcePositions: projectSources(),
    render(delta, state) {
      elapsed += delta;
      uniforms.uTime.value = elapsed;
      uniforms.uReveal.value = reduced ? 1 : Math.min(1, uniforms.uReveal.value + delta * 0.5);
      uniforms.uMorph.value = reduced ? 0.0 : phaseMorph(elapsed);
      uniforms.uFade.value = 1 - (state && state.condense ? state.condense * 0.92 : 0);

      /* 세 지점이 돌아가며 숨 쉬듯 크게 운다 */
      if (elapsed > nextEmit) {
        emit(emitTurn % 3, 0.8);
        emitTurn += 1;
        nextEmit = elapsed + 2.6;
      }
      for (let i = 0; i < 3; i++) {
        amp[i] += (BASE_AMP - amp[i]) * Math.min(1, delta * 1.1);
        srcData[i].w = amp[i];
      }

      const drift = state && state.condense ? state.condense : 0;
      points.rotation.y = Math.sin(elapsed * 0.08) * 0.045 + (state ? state.tilt * 0.12 : 0);
      camera.position.y = 1.80 + Math.sin(elapsed * 0.22) * 0.05 + drift * 0.5;
      camera.lookAt(0, 0.48 - drift * 0.2, 0);

      renderer.render(scene, camera);
      return uniforms.uMorph.value;
    },
    dispose() {
      geometry.dispose(); material.dispose(); renderer.dispose(); canvas.remove();
    },
    canvas
  };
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
        const a = data[i + 3];
        if (a < 90) continue;
        const r = data[i] / 255, gg = data[i + 1] / 255, b = data[i + 2] / 255;
        if (r > 0.94 && gg > 0.94 && b > 0.94) continue;   // 흰 여백 제외
        out.push({ u: x / W, v: y / H, aspect, r, g: gg, b });
      }
    }
    return out;
  } finally {
    URL.revokeObjectURL(href);
  }
}
