// 3D opening of the home page.
//   0.0-2.2  fly down a tunnel of three streams of light (saffron, white, green)
//   1.5-3.1  the streams come together and form the emblem, point by point
//   3.0-4.6  flash: the emblem becomes a solid gold-edged medal, the points become its orbit
//   3.5-5.7  the name and motto
//   5.7-6.8  the camera flies through the medal into the website
// Everything is a function of the time t, so it stays in sync at any frame rate.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, AdditiveBlending, NormalBlending,
  Mesh, CircleGeometry, CylinderGeometry, TorusGeometry, PlaneGeometry, TextureLoader, SRGBColorSpace, DoubleSide,
} from 'three';

const api = window.bmmIntro, el = document.getElementById('intro');
if (api && el && document.documentElement.classList.contains('intro-on')) {
  start().catch((e) => { console.warn('Intro skipped:', e.message); api.end(); });
}

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const outCubic = (x) => 1 - Math.pow(1 - x, 3);
const outExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const END = 6.9, EXIT = 5.7, R = 2.35;

async function start() {
  const canvas = el.querySelector('canvas'), small = Math.min(innerWidth, innerHeight) < 700;
  const renderer = new WebGLRenderer({ canvas, antialias: !small, powerPreference: 'high-performance' });
  renderer.setClearColor(0x030614, 1);
  let px = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
  renderer.setPixelRatio(px);
  const scene = new Scene(), camera = new PerspectiveCamera(50, 1, 0.1, 120);
  const tex = await new TextureLoader().loadAsync('/img/logo.webp');
  tex.colorSpace = SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();

  // ---------------------------------------------------------- the points
  const G = small ? 118 : 190, cv = document.createElement('canvas'); cv.width = cv.height = G;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(tex.image, 0, 0, G, G);
  const d = cx.getImageData(0, 0, G, G).data, pos = [], col = [], seed = [];
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const i = (y * G + x) * 4; if (d[i + 3] < 130) continue;
    pos.push(((x + 0.5) / G - 0.5) * 2 * R, (0.5 - (y + 0.5) / G) * 2 * R, 0);
    col.push(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
    seed.push(Math.random(), Math.random(), Math.random(), Math.random());
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('aCol', new Float32BufferAttribute(col, 3));
  geo.setAttribute('aSeed', new Float32BufferAttribute(seed, 4));
  const U = { uT: { value: 0 }, uForm: { value: 0 }, uOrbit: { value: 0 }, uFly: { value: 0 }, uSize: { value: 1 }, uFade: { value: 1 } };
  const points = new Points(geo, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: U,
    vertexShader: `
      attribute vec3 aCol; attribute vec4 aSeed; varying vec3 vC; varying float vA;
      uniform float uT, uForm, uOrbit, uFly, uSize;
      vec3 band(float s){ return s < .3333 ? vec3(1.,.5,.13) : (s < .6666 ? vec3(.93,.96,1.) : vec3(.08,.78,.4)); }
      float ease(float x){ x = clamp(x,0.,1.); return x*x*x*(x*(x*6.-15.)+10.); }
      void main(){
        float k = floor(aSeed.x*3.), fr = fract(aSeed.x*3.);
        // 1. three streams twisted round the camera path
        float u = fract(aSeed.y + uT*.16), z = mix(-58., 16., u);
        float a = z*.17 + k*2.0944 + uT*.9 + (fr-.5)*1.15;
        float r = 3.1 + sin(z*.22 + uT*1.6 + k)*.55 + (aSeed.z-.5)*1.1;
        vec3 p1 = vec3(cos(a)*r, sin(a)*r, z);
        // 2. the emblem
        float f = ease(uForm*1.75 - aSeed.w*.45 - length(position.xy)/${R.toFixed(2)}*.3);
        vec3 p2 = position; p2.z += (aSeed.z-.5)*.16 + sin(uT*2. + position.x*2.)*.04;
        vec3 p = mix(p1, p2, f);
        float sw = sin(f*3.14159), an = sw*(2.2 + aSeed.y*1.4);
        p.xy = mat2(cos(an), -sin(an), sin(an), cos(an))*p.xy*(1. + sw*.35);
        // 3. a tilted orbit round the medal
        float o = ease(uOrbit*1.5 - aSeed.w*.5);
        float oa = aSeed.y*6.28318 + uT*(.75 - aSeed.x*.3), or_ = 3.15 + aSeed.x*2.5 + (aSeed.z-.5)*.25;
        vec3 p3 = vec3(cos(oa)*or_, sin(oa)*or_*.22 + (aSeed.w-.5)*.1, sin(oa)*or_*.95);
        p3.xy = mat2(.956,.292,-.292,.956)*p3.xy;
        vec3 dir = normalize(vec3(position.xy, (aSeed.z-.35)*2.4) + 1e-4);
        p = mix(p, p3, o) + dir*sin(o*3.14159)*(1.2 + aSeed.y*2.6);
        // 4. rush past the camera
        p += normalize(p + vec3(0.,0.,2.))*uFly*uFly*(6. + aSeed.y*10.);
        vec4 mv = modelViewMatrix*vec4(p, 1.);
        gl_Position = projectionMatrix*mv;
        vec3 lift = max(aCol, vec3(.07,.12,.42));
        vC = mix(mix(band(aSeed.x), lift*1.25 + .04, smoothstep(.55,1.,f)), band(aSeed.x), o);
        float tw = .65 + .35*sin(uT*5. + aSeed.w*40.);
        vA = mix(smoothstep(0.,.12,u)*(1.-smoothstep(.93,1.,u))*tw*1.15, 1., f); vA = mix(vA, tw*.75, o);
        vA *= smoothstep(.1, 1.2, -mv.z);
        float s = mix(.95 + aSeed.w*aSeed.w*2.6, .98, f); s = mix(s, .4 + aSeed.w*.9, o);
        gl_PointSize = clamp(uSize*s/max(-mv.z,.1), 1., 46.);
      }`,
    fragmentShader: `varying vec3 vC; varying float vA; uniform float uFade;
      void main(){ float d = length(gl_PointCoord-.5); if (d > .5) discard; float g = smoothstep(.5,0.,d); gl_FragColor = vec4(vC*(.75+g*.7), g*vA*uFade); }`,
  }));
  points.frustumCulled = false; scene.add(points);

  // ----------------------------------------------- light rays behind it all
  const ray = { uT: U.uT, uA: { value: 0 } };
  const rays = new Mesh(new PlaneGeometry(34, 34), new ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: ray,
    vertexShader: 'varying vec2 vU; void main(){ vU = uv-.5; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vU; uniform float uT, uA;
      void main(){ float d = length(vU), a = atan(vU.y, vU.x);
        float r = .5+.5*sin(a*9. + uT*.5); r *= .5+.5*sin(a*14. - uT*.35); r = pow(r, 1.6);
        vec3 warm = mix(vec3(1.,.62,.2), vec3(.12,.75,.42), smoothstep(-.12,.12,-vU.y));
        float core = exp(-d*13.)*.9, beam = r*exp(-d*7.)*.75;
        gl_FragColor = vec4(mix(vec3(.22,.4,1.), warm, .62)*(core+beam)*uA, 1.); }`,
  }));
  rays.position.z = -3; rays.renderOrder = -2; scene.add(rays);

  // ----------------------------------------------------------- the medal
  const medal = new Group(), M = { uT: U.uT, uMap: { value: tex }, uSweep: { value: -2 }, uA: { value: 0 }, uHot: { value: 0 } };
  const T = 0.3;
  const faceMat = new ShaderMaterial({
    transparent: true, uniforms: M, blending: NormalBlending,
    vertexShader: 'varying vec2 vU; varying vec3 vN; void main(){ vU = uv; vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D uMap; uniform float uSweep, uA, uHot; varying vec2 vU; varying vec3 vN;
      void main(){ vec4 c = texture2D(uMap, vU); vec3 b = mix(vec3(.02,.05,.2), c.rgb, c.a);
        float l = .5 + .5*max(vN.z, 0.); float s = vU.x + vU.y*.45 - uSweep;
        b = b*l + vec3(1.,.95,.8)*(exp(-s*s*90.)*.6 + exp(-pow(s-.16,2.)*700.)*.35);
        b += vec3(1.,.86,.55)*pow(clamp(1.-abs(vN.z),0.,1.),3.)*.5 + uHot*vec3(1.,.93,.78);
        gl_FragColor = vec4(b, uA);
        #include <colorspace_fragment>
      }`,
  });
  const goldMat = new ShaderMaterial({
    transparent: true, uniforms: M, side: DoubleSide,
    vertexShader: 'varying vec3 vN, vP; void main(){ vN = normalize(normalMatrix*normal); vP = (modelViewMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*vec4(vP,1.); }',
    fragmentShader: `varying vec3 vN, vP; uniform float uA, uHot, uT;
      void main(){ vec3 n = normalize(vN), r = reflect(normalize(vP), n);
        float h = r.y*.5+.5, bands = smoothstep(.35,.5,h)*.7 + smoothstep(.72,.8,h)*(1.-smoothstep(.86,.95,h))*1.1 + pow(max(r.x*.6+r.z*.5,0.),6.)*.9;
        vec3 c = mix(vec3(.2,.09,.01), vec3(1.,.68,.17), clamp(bands,0.,1.)) + vec3(1.,.9,.65)*max(bands-.85,0.)*1.1;
        gl_FragColor = vec4(c + uHot*vec3(1.,.9,.7), uA);
        #include <colorspace_fragment>
      }`,
  });
  const front = new Mesh(new CircleGeometry(R, 96), faceMat); front.position.z = T / 2;
  const back = new Mesh(new CircleGeometry(R, 96), faceMat); back.position.z = -T / 2; back.rotation.y = Math.PI;
  const side = new Mesh(new CylinderGeometry(R + 0.02, R + 0.02, T, 128, 1, true), goldMat); side.rotation.x = Math.PI / 2;
  medal.add(front, back, side);
  [T / 2, -T / 2].forEach((z) => { const b = new Mesh(new TorusGeometry(R + 0.03, 0.075, 16, 160), goldMat); b.position.z = z; medal.add(b); });
  scene.add(medal);

  // ---------------------------------------------- shock waves at the flash
  const waves = [[1, 0.5, 0.13], [0.93, 0.96, 1], [0.08, 0.8, 0.42]].map((c, i) => {
    const u = { uC: { value: c }, uP: { value: 0 } };
    const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, uniforms: u,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uP;
        void main(){ float d = length(vU), w = .055*(1.-uP)+.012, e = (d-.8)/w; float a = (exp(-e*e)*.85 + exp(-abs(e)*.55)*.16)*(1.-uP)*(1.-smoothstep(.9,1.,d)); gl_FragColor = vec4(uC, a); }`,
    }));
    m.rotation.x = -0.35 - i * 0.25; m.rotation.y = (i - 1) * 0.35; scene.add(m);
    return { m, u, t0: 3.0 + i * 0.13 };
  });

  // ------------------------------------------------------- a far star field
  const SN = small ? 350 : 900, sp = new Float32Array(SN * 3);
  for (let i = 0; i < SN; i++) { const a = Math.random() * 6.283, r = 9 + Math.random() * 32; sp[i * 3] = Math.cos(a) * r; sp[i * 3 + 1] = Math.sin(a) * r; sp[i * 3 + 2] = -45 + Math.random() * 50; }
  const sgeo = new BufferGeometry(); sgeo.setAttribute('position', new Float32BufferAttribute(sp, 3));
  scene.add(new Points(sgeo, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uFade: U.uFade, uSize: U.uSize },
    vertexShader: 'uniform float uSize; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(uSize*.9/max(-mv.z,.1),1.,5.); }',
    fragmentShader: 'uniform float uFade; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(.7,.8,1.,smoothstep(.5,0.,d)*.6*uFade); }',
  })));

  // -------------------------------------------------------------- framing
  let dist = 9, lift = 0.8;
  const resize = () => {
    const w = innerWidth, h = innerHeight, asp = w / h;
    renderer.setSize(w, h, false); camera.aspect = asp; camera.updateProjectionMatrix();
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    dist = Math.max(R / (tan * 0.47), R / (tan * asp * 0.74)); // medal: 47% of the height, or 74% of a narrow screen
    lift = dist * tan * (asp < 0.8 ? 0.2 : 0.27); // raise the medal to leave room for the name
    U.uSize.value = (h * px) / (2 * tan) * ((2 * R) / G) * 1.75;
  };
  resize(); addEventListener('resize', resize);

  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e) => { mouse.tx = (e.clientX / innerWidth - 0.5) * 2; mouse.ty = (e.clientY / innerHeight - 0.5) * 2; };
  addEventListener('pointermove', onMove, { passive: true });

  // -------------------------------------------------------- one moment, t
  const flash = el.querySelector('.intro-flash');
  function draw(t, calm) {
    const exit = seg(t, EXIT, END - 0.05), ex = Math.pow(exit, 2.2);
    mouse.x += (mouse.tx - mouse.x) * 0.07; mouse.y += (mouse.ty - mouse.y) * 0.07;
    U.uT.value = t;
    U.uForm.value = seg(t, 1.45, 3.05);
    U.uOrbit.value = seg(t, 3.02, 4.5);
    U.uFly.value = ex * 1.3;
    U.uFade.value = smooth(seg(t, 0, 0.5)) * (1 - seg(t, END - 0.3, END));

    // camera: down the tunnel, settle, then through the medal
    const come = smooth(seg(t, 0, 2.7)), push = 1 - 0.05 * seg(t, 3.1, EXIT);
    camera.position.set(mouse.x * 0.45 * come, -mouse.y * 0.3 * come, (dist + (1 - come) * 13) * push - ex * (dist - 0.6));
    camera.lookAt(0, 0, camera.position.z - 10);
    camera.rotation.z = (1 - come) * 0.9 - ex * 0.25;
    const y = lift * smooth(seg(t, 1.3, 3)) * (1 - smooth(exit));
    points.position.y = rays.position.y = medal.position.y = y;
    waves.forEach((w) => { w.m.position.y = y; const p = seg(t, w.t0, w.t0 + 1.25); w.m.visible = p > 0 && p < 1; w.u.uP.value = p; w.m.scale.setScalar(1.5 + outCubic(p) * dist * 1.25); });

    // medal: two decelerating turns, then a gentle sway
    const on = seg(t, 3.0, 3.18); medal.visible = on > 0;
    M.uA.value = on * (1 - smooth(seg(ex, 0.42, 0.85))); M.uHot.value = Math.pow(1 - seg(t, 3.0, 3.75), 2) * 1.1;
    M.uSweep.value = t < 4.4 ? -1 : -0.3 + seg(t, 4.4, 5.5) * 2.2;
    const settle = outExpo(seg(t, 3.0, 4.9));
    medal.rotation.set(0.1 * Math.sin(t * 1.1) * settle + mouse.y * 0.2, (1 - settle) * -Math.PI * 4 + 0.2 * Math.sin(t * 1.3) * settle + mouse.x * 0.3 + ex * 1.2, 0);
    medal.scale.setScalar((0.86 + 0.14 * outCubic(seg(t, 3, 3.7))) * (1 + ex * 0.6));
    ray.uA.value = 0.35 * seg(t, 1.6, 3) + 0.75 * seg(t, 3, 3.25) + Math.pow(1 - seg(t, 3.02, 3.9), 2) * (t > 3 ? 0.9 : 0);

    // the page's own layers
    flash.style.opacity = t < 2.92 ? 0 : t < 3.02 ? (t - 2.92) * 6 : 0.6 * Math.pow(1 - seg(t, 3.02, 3.6), 2);
    el.classList.toggle('named', t >= 3.45 && t < EXIT);
    el.classList.toggle('leaving', t >= EXIT);
    el.style.opacity = 1 - smooth(seg(t, END - 0.6, END));
    if (t >= END - 0.7) api.reveal();
    if (calm !== undefined) { // seconds into the calm version
      el.classList.add('named'); canvas.style.opacity = smooth(seg(calm, 0, 0.8));
      el.style.opacity = 1 - smooth(seg(calm, 2.8, 3.4)); if (calm > 2.7) api.reveal();
    }
    renderer.render(scene, camera);
  }

  // ------------------------------------------------------------- running
  let t = 0, last = 0, raf = 0, n = 0, slow = 0, over = false, held = false;
  function finish() {
    if (over) return; over = true; cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('pointermove', onMove);
    ['keydown', 'wheel', 'touchmove'].forEach((k) => removeEventListener(k, onKey));
    api.end();
    scene.traverse((o) => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); }); tex.dispose(); renderer.dispose(); renderer.forceContextLoss();
  }
  let skipping = false;
  function skip() {
    if (skipping || over) return; skipping = true; api.reveal();
    el.style.transition = 'opacity .45s'; el.style.opacity = 0; el.style.pointerEvents = 'none'; setTimeout(finish, 460);
  }
  function onKey(e) { if (e.type !== 'keydown' || /^(Escape|Enter| |ArrowDown|PageDown|End)$/.test(e.key)) { if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); skip(); } }
  el.querySelector('.intro-skip').addEventListener('click', skip);
  addEventListener('keydown', onKey); addEventListener('wheel', onKey, { passive: true }); addEventListener('touchmove', onKey, { passive: true });
  canvas.addEventListener('webglcontextlost', () => finish());

  function tick(now) {
    if (over || held) return;
    raf = requestAnimationFrame(tick);
    const dt = (now - last) / 1000; last = now;
    t += Math.min(dt, 0.066); n++;
    // too heavy for this device: drop the resolution rather than stutter
    if (n > 5 && dt > 0.04) slow++;
    if (n === 30 || n === 70) { if (slow > 12 && px > 1) { px = Math.max(1, px * 0.62); renderer.setPixelRatio(px); resize(); } slow = 0; }
    if (api.calm && !skipping) { if (t >= 3.4) finish(); else draw(4.95 + t * 0.2, t); return; }
    if (skipping) { if (!api.calm) draw(Math.min(t, EXIT)); return; }
    if (t >= END) { finish(); return; }
    draw(t);
  }
  // compile the shaders first so the first frames do not hitch
  medal.visible = true; await renderer.compileAsync(scene, camera);
  if (!document.documentElement.classList.contains('intro-on')) { renderer.dispose(); return; } // timed out or skipped while loading
  try { sessionStorage.setItem('bmm_intro', '1'); } catch (e) { /* private mode */ }
  api.started = true; el.classList.add('on');
  el.addEventListener('intro:seek', (e) => { held = true; cancelAnimationFrame(raf); draw(e.detail); }); // freeze on one moment (used for checking)
  if (api.calm) draw(4.95, 0); else draw(0);
  last = performance.now(); raf = requestAnimationFrame(tick);
}
