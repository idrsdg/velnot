/* Velnot landing — "Gece radyo stüdyosu" hero scene (three.js r187, bundled by build.mjs into
   silent-note-landing/assets/studio-hero.min.js).

   A real photo of an open-reel recorder (CC BY-SA 4.0, Khaosaming, Wikimedia Commons; maker marks painted
   over in the image file itself) hangs on an acoustic-foam wall under an ON AIR lamp. Its reels turn, a coral
   sound wave leaves the VU meter and becomes sample transcript lines, and a sample to-do card floats in front.
   Every visible word comes from the page's i18n dictionary (window.vnText), so all 14 languages are drawn.

   Budget: one WebGL context, DPR capped at 1.5, no frames while the hero is offscreen or the tab is hidden,
   a single static frame for prefers-reduced-motion. Without WebGL the photo + HTML fallback stays visible. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const stage = document.getElementById('heroStage');
const PHOTO_URL = '/assets/img/reel-recorder.jpg';
const NAVY = 0x070d24, CORAL = 0xff6b5b;
const SANS = '"Jost", "Segoe UI", system-ui, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
const params = new URLSearchParams(location.search);
const QA = params.get('qa') === '1';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches || params.get('rm') === '1';

const EN = { rec: 'RECORDING', speaker: 'SPEAKER', sample: 'SAMPLE', sum: 'SUMMARY', todo: 'Action items',
  l1: "Let's finish the draft by Friday.", l2: "I'll share the new screens Tuesday morning.", l3: "Let's do the client presentation the same day.",
  t1: 'Draft — Friday', t2: 'Share screens — Tuesday', t3: 'Client presentation — Tuesday' };
const S = (k) => { const v = window.vnText && window.vnText('scene.' + k); return typeof v === 'string' ? v : EN[k]; };
const lang = () => document.documentElement.getAttribute('lang') || 'en';
const isRTL = () => document.documentElement.getAttribute('dir') === 'rtl';

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

async function start() {
  if (!stage || params.get('gl') === '0' || !webglOK()) return; // ?gl=0: QA hook to view the no-WebGL fallback
  const img = await new Promise((res, rej) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = rej; i.src = PHOTO_URL; });
  try { await Promise.race([Promise.all([document.fonts.load('600 52px "Jost"'), document.fonts.load('500 26px "IBM Plex Mono"')]), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* system fonts */ }

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-gl';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return; }
  stage.insertBefore(canvas, stage.firstChild);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene(); scene.background = new THREE.Color(NAVY);
  scene.fog = new THREE.Fog(NAVY, 26, 52);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
  const look = new THREE.Vector3(); const camBase = new THREE.Vector3(0, 0, 20);

  scene.add(new THREE.HemisphereLight(0x6f84d8, 0x05060f, 0.9));
  const key = new THREE.SpotLight(0xdfe6ff, 140, 44, 0.42, 0.7, 1.4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.radius = 5;
  scene.add(key, key.target);

  /* acoustic foam wall: wedge tiles alternating direction, lit from above */
  const foam = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const n = 4, s = 256 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const horiz = (i + j) % 2 === 0, x0 = i * s, y0 = j * s;
      for (let k = 0; k < 3; k++) {
        const g = horiz ? x.createLinearGradient(0, y0 + k * s / 3, 0, y0 + (k + 1) * s / 3) : x.createLinearGradient(x0 + k * s / 3, 0, x0 + (k + 1) * s / 3, 0);
        g.addColorStop(0, horiz ? '#d8d8d8' : '#a8a8a8'); g.addColorStop(0.55, '#8a8a8a'); g.addColorStop(1, '#4a4a4a');
        x.fillStyle = g;
        if (horiz) x.fillRect(x0, y0 + k * s / 3, s, s / 3); else x.fillRect(x0 + k * s / 3, y0, s / 3, s);
      }
      x.strokeStyle = 'rgba(0,0,0,.8)'; x.lineWidth = 3; x.strokeRect(x0 + 1, y0 + 1, s - 2, s - 2);
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 25); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 56), new THREE.MeshStandardMaterial({ color: 0x18244f, map: foam, bumpMap: foam, bumpScale: 1.2, roughness: 0.97 }));
  wall.position.set(3.6, 0, -1.6); wall.receiveShadow = true; scene.add(wall);

  /* the photograph as a framed print + a soft halo of itself behind it */
  const photoTex = new THREE.Texture(img); photoTex.colorSpace = THREE.SRGBColorSpace; photoTex.anisotropy = 8; photoTex.needsUpdate = true;
  const small = document.createElement('canvas'); small.width = 64; small.height = 48; const sx = small.getContext('2d');
  sx.drawImage(img, 10, 8, 44, 32); sx.globalCompositeOperation = 'destination-in';
  const sg = sx.createRadialGradient(32, 24, 4, 32, 24, 30); sg.addColorStop(0, 'rgba(0,0,0,1)'); sg.addColorStop(0.6, 'rgba(0,0,0,.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = sg; sx.fillRect(0, 0, 64, 48);
  const blurTex = new THREE.CanvasTexture(small); blurTex.colorSpace = THREE.SRGBColorSpace;
  const PW = 6.9, PH = PW * img.naturalHeight / img.naturalWidth;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(20, 15), new THREE.MeshBasicMaterial({ map: blurTex, transparent: true, opacity: 0.5, depthWrite: false, color: 0x8ea0ff }));
  scene.add(glow);
  const photo = new THREE.Group(); scene.add(photo);
  const frame = new THREE.Mesh(new RoundedBoxGeometry(PW + 0.22, PH + 0.22, 0.18, 4, 0.05), new THREE.MeshStandardMaterial({ color: 0x0d1029, roughness: 0.4, metalness: 0.5 }));
  frame.position.z = -0.1; frame.castShadow = true; frame.receiveShadow = true; photo.add(frame);
  const photoMat = new THREE.MeshStandardMaterial({ map: photoTex, color: 0xbfcaff, emissive: 0xffffff, emissiveMap: photoTex, emissiveIntensity: 0.22, roughness: 0.55 });
  const print = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), photoMat); print.position.z = 0.002; print.receiveShadow = true; photo.add(print);
  const gradeC = document.createElement('canvas'); gradeC.width = gradeC.height = 256; const gx = gradeC.getContext('2d');
  const gg = gx.createRadialGradient(150, 170, 10, 128, 128, 200); gg.addColorStop(0, 'rgba(7,13,36,0)'); gg.addColorStop(1, 'rgba(7,13,36,.72)');
  gx.fillStyle = gg; gx.fillRect(0, 0, 256, 256);
  const grade = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gradeC), transparent: true, depthWrite: false }));
  grade.position.z = 0.03; grade.renderOrder = 2; photo.add(grade);
  const P = (x, y, z = 0) => new THREE.Vector3((x / 1920 - 0.5) * PW, (0.5 - y / 1440) * PH, z);
  function reel(cx, cy, r) {
    const g = new THREE.CircleGeometry(r / 1920 * PW, 96); const uv = g.attributes.uv, pos = g.attributes.position, k = 1920 / PW;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + pos.getX(i) * k) / 1920, 1 - (cy - pos.getY(i) * k) / 1440);
    const m = new THREE.Mesh(g, photoMat); m.position.copy(P(cx, cy, 0.012)); photo.add(m); return m;
  }
  const reelL = reel(578, 545, 368), reelR = reel(1410, 548, 360);

  /* text textures (redrawn on language change) */
  function fit(x, text, weight, size, family, maxW) {
    let s = size; x.font = `${weight} ${s}px ${family}`;
    while (s > 10 && x.measureText(text).width > maxW) { s -= 2; x.font = `${weight} ${s}px ${family}`; }
    return s;
  }
  function canvasTex(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, x: c.getContext('2d'), t };
  }
  const lampA = canvasTex(512, 160), lampB = canvasTex(512, 160);
  function drawLamp() {
    [[lampA, false], [lampB, true]].forEach(([T, textOnly]) => {
      const x = T.x; x.clearRect(0, 0, 512, 160);
      x.fillStyle = textOnly ? '#000' : '#7a1610'; x.fillRect(0, 0, 512, 160);
      if (!textOnly) { const g = x.createRadialGradient(256, 80, 10, 256, 80, 260); g.addColorStop(0, 'rgba(255,107,91,.55)'); g.addColorStop(1, 'rgba(120,20,16,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 160); }
      x.fillStyle = textOnly ? '#ff8a78' : '#ffe9df'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'ltr';
      x.font = `700 66px ${SANS}`; x.fillText('ON AIR', 256, 62);
      const sub = '●  ' + S('rec'); fit(x, sub, 600, 30, SANS, 440); x.fillText(sub, 256, 122);
      T.t.needsUpdate = true;
    });
  }
  const lamp = new THREE.Group(); scene.add(lamp);
  const lampBox = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.95, 0.4, 4, 0.08), new THREE.MeshStandardMaterial({ color: 0x15151c, roughness: 0.3, metalness: 0.7 }));
  lampBox.castShadow = true; lamp.add(lampBox);
  const lampFace = new THREE.Mesh(new THREE.PlaneGeometry(2.36, 0.74), new THREE.MeshStandardMaterial({ map: lampA.t, emissive: 0xffffff, emissiveMap: lampB.t, emissiveIntensity: 1.2, roughness: 0.3 }));
  lampFace.position.z = 0.205; lamp.add(lampFace);
  const lampLight = new THREE.PointLight(0xff5a48, 14, 10, 1.4); lampLight.position.set(0, -1.6, 1.6); lamp.add(lampLight);
  const recLight = new THREE.PointLight(CORAL, 9, 7, 1.5); scene.add(recLight);

  const lines = [0, 1, 2].map(() => {
    const T = canvasTex(1024, 128);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 0.625), new THREE.MeshBasicMaterial({ map: T.t, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.userData.T = T; scene.add(m); return m;
  });
  function drawLines() {
    const rtl = isRTL();
    lines.forEach((m, i) => {
      const { x, t } = m.userData.T; x.clearRect(0, 0, 1024, 128);
      x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left'; x.textBaseline = 'middle';
      const X = rtl ? 1016 : 8;
      const meta = `00:0${2 + i * 3}:1${i}   ${S('speaker')} ${i === 1 ? 2 : 1}  ·  ${S('sample')}`;
      fit(x, meta, 500, 26, MONO, 1000); x.fillStyle = '#ff8f80'; x.fillText(meta, X, 30);
      const s = S('l' + (i + 1)); fit(x, s, 600, 52, SANS, 1000); x.fillStyle = '#f4ecdf'; x.fillText(s, X, 90);
      t.needsUpdate = true;
    });
  }

  const cardT = canvasTex(900, 560);
  function drawCard() {
    const x = cardT.x, rtl = isRTL(); x.clearRect(0, 0, 900, 560);
    x.fillStyle = '#f4ecdf'; x.beginPath(); x.roundRect(0, 0, 900, 560, 36); x.fill();
    x.direction = rtl ? 'rtl' : 'ltr'; x.textAlign = rtl ? 'right' : 'left'; x.textBaseline = 'alphabetic';
    const L = (v) => (rtl ? 900 - v : v);
    const lbl = `${S('sum')}  ·  ${S('sample')}`; fit(x, lbl, 600, 30, MONO, 790); x.fillStyle = '#e0503f'; x.fillText(lbl, L(56), 82);
    fit(x, S('todo'), 700, 52, SANS, 790); x.fillStyle = '#0b1230'; x.fillText(S('todo'), L(56), 162);
    [S('t1'), S('t2'), S('t3')].forEach((it, i) => {
      const y = 250 + i * 92, bx = rtl ? 900 - 56 - 48 : 56;
      x.strokeStyle = '#0b1230'; x.lineWidth = 4; x.beginPath(); x.roundRect(bx, y - 26, 48, 48, 10); x.stroke();
      if (i < 2) { x.strokeStyle = '#ff6b5b'; x.lineWidth = 7; x.beginPath(); x.moveTo(bx + 10, y); x.lineTo(bx + 22, y + 13); x.lineTo(bx + 42, y - 16); x.stroke(); }
      fit(x, it, 500, 40, SANS, 700); x.fillStyle = '#1b2347'; x.fillText(it, L(134), y + 14);
    });
    cardT.t.needsUpdate = true;
  }
  const cardSide = new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.7 });
  const card = new THREE.Mesh(new RoundedBoxGeometry(2.9, 1.8, 0.06, 3, 0.03),
    [cardSide, cardSide, cardSide, cardSide, new THREE.MeshStandardMaterial({ map: cardT.t, roughness: 0.7, emissive: 0xffffff, emissiveMap: cardT.t, emissiveIntensity: 0.25 }), cardSide]);
  card.castShadow = true; scene.add(card);

  /* sound wave (two strands of glowing beads) */
  const N = 150;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: CORAL, emissiveIntensity: 2.2, roughness: 0.4 }), N * 2);
  dots.frustumCulled = false; scene.add(dots);
  let wavePath = null;

  /* dust in the lamp light */
  const dustN = 200, dustGeo = new THREE.BufferGeometry(), dp = new Float32Array(dustN * 3);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < dustN; i++) { dp[i * 3] = rnd() * 11 - 1; dp[i * 3 + 1] = rnd() * 9 - 4.5; dp[i * 3 + 2] = rnd() * 3; }
  const dustY = Float32Array.from(dp);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffc9b5, size: 0.025, transparent: true, opacity: 0.5, depthWrite: false }));
  scene.add(dust);

  /* layout: mirror for right-to-left pages, re-arrange for narrow (stacked) screens, fit the camera */
  let mode = { rtl: null, mobile: null }, lineBase = [], lineScale = 1, cardBaseY = 0;
  const CX = 3.6; const mx = (x) => (mode.rtl ? 2 * CX - x : x); const my = (r) => (mode.rtl ? -r : r);
  function arrange() {
    const m = mode.mobile;
    photo.position.set(mx(3.55), -1.25, 0); photo.rotation.set(-0.05, my(m ? -0.08 : -0.2), 0);
    glow.position.set(mx(4.0), -1.0, -1.5);
    key.position.set(mx(1), 9, 12); key.target.position.set(mx(3.6), -1, 0);
    lamp.position.set(mx(m ? 5.9 : 6.55), m ? 5.75 : 3.05, -0.6); lamp.scale.setScalar(m ? 0.95 : 0.82);
    lineScale = m ? 1.4 : 1;
    lineBase = lines.map((l, i) => {
      const p = m ? new THREE.Vector3(mx(3.55), 4.45 - i * 0.9, 1.1) : new THREE.Vector3(mx(2.15), 3.62 - i * 0.66, 1.1);
      l.scale.setScalar(lineScale); l.rotation.y = my(-0.06); l.position.copy(p); return p;
    });
    cardBaseY = m ? -4.1 : -3.05;
    card.position.set(mx(m ? 4.7 : 6.25), cardBaseY, 2.2); card.rotation.set(-0.06, my(-0.24), my(0.03));
    card.scale.setScalar(m ? 1.6 : 1);
    scene.updateMatrixWorld(true);
    const vu = photo.localToWorld(P(1003, 1150, 0.25));
    recLight.position.copy(vu).add(new THREE.Vector3(0, 0.6, 1.2));
    const mid = photo.localToWorld(P(1000, 560, 0.5)), top = photo.localToWorld(P(990, 40, 0.8));
    wavePath = m
      ? new THREE.CatmullRomCurve3([vu, mid, top, new THREE.Vector3(mx(3.4), 1.66, 1.1), new THREE.Vector3(mx(1.6), 1.7, 1.1), new THREE.Vector3(mx(0.2), 1.7, 1.1)])
      : new THREE.CatmullRomCurve3([vu, mid, top, new THREE.Vector3(mx(2.2), 1.62, 1.15), new THREE.Vector3(mx(0.6), 1.56, 1.1), new THREE.Vector3(mx(-0.45), 1.56, 1.1)]);
  }
  const box = new THREE.Box3(), tmpBox = new THREE.Box3();
  let W = 1, H = 1;
  function fitCamera() {
    box.makeEmpty();
    [frame, lampBox, card].forEach((o) => box.union(tmpBox.setFromObject(o)));
    lines.forEach((l) => box.union(tmpBox.setFromObject(l)));
    const bw = box.max.x - box.min.x, bh = box.max.y - box.min.y, bcx = (box.max.x + box.min.x) / 2, bcy = (box.max.y + box.min.y) / 2;
    let rx0 = 0.04, rx1 = 0.96; const ry0 = mode.mobile ? 0.1 : 0.08, ry1 = mode.mobile ? 0.94 : 0.95;
    if (!mode.mobile) {
      const copy = document.querySelector('.hero-copy'); const sr = stage.getBoundingClientRect();
      if (copy && sr.width) {
        const cr = copy.getBoundingClientRect();
        if (mode.rtl) { rx1 = Math.max(0.5, Math.min(0.62, (cr.left - sr.left - 32) / sr.width)); rx0 = 0.03; }
        else { rx0 = Math.min(0.5, Math.max(0.38, (cr.right - sr.left + 32) / sr.width)); rx1 = 0.97; }
      }
    }
    const aspect = W / H, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), k = mode.mobile ? 1.06 : 1.1;
    const hv = Math.max((bh * k) / (ry1 - ry0), (bw * k) / ((rx1 - rx0) * aspect));
    const d = Math.max(mode.mobile ? 14 : 19, hv / (2 * tan));
    const Hv = 2 * d * tan, Wv = Hv * aspect;
    look.set(bcx - ((rx0 + rx1) / 2 - 0.5) * Wv, bcy + ((ry0 + ry1) / 2 - 0.5) * Hv, 0);
    camBase.set(look.x, look.y, d);
    camera.aspect = aspect; camera.updateProjectionMatrix();
    // Objects sit at different depths, so refine against the real projection of every corner.
    const tx0 = rx0 * 2 - 1, tx1 = rx1 * 2 - 1, ty0 = 1 - ry1 * 2, ty1 = 1 - ry0 * 2;
    for (let it = 0; it < 4; it++) {
      camera.position.copy(camBase); camera.lookAt(look); camera.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      [frame, lampBox, card, ...lines].forEach((o) => {
        tmpBox.setFromObject(o);
        for (let c = 0; c < 8; c++) {
          corner.set(c & 1 ? tmpBox.max.x : tmpBox.min.x, c & 2 ? tmpBox.max.y : tmpBox.min.y, c & 4 ? tmpBox.max.z : tmpBox.min.z).project(camera);
          x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
        }
      });
      const sc = Math.max((x1 - x0) / (tx1 - tx0), (y1 - y0) / (ty1 - ty0));
      const dNew = Math.max(mode.mobile ? 14 : 19, camBase.z * sc);
      const Hn = 2 * camBase.z * tan, Wn = Hn * aspect;
      look.x += (((x0 + x1) / 2) - ((tx0 + tx1) / 2)) / 2 * Wn;
      look.y += (((y0 + y1) / 2) - ((ty0 + ty1) / 2)) / 2 * Hn;
      camBase.set(look.x, look.y, dNew);
    }
  }
  const corner = new THREE.Vector3();

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.5, 0.92); composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    const r = stage.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    const mobile = W < 760, rtl = isRTL();
    if (mobile !== mode.mobile || rtl !== mode.rtl) { mode = { rtl, mobile }; arrange(); }
    renderer.setSize(W, H, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H);
    fitCamera(); renderFrame(lastT);
  }

  /* animation */
  let mxp = 0, myp = 0;
  stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); mxp = (e.clientX - r.left) / r.width - 0.5; myp = (e.clientY - r.top) / r.height - 0.5; });
  const tmp = new THREE.Object3D(), col = new THREE.Color(), cWarm = new THREE.Color(CORAL), cCream = new THREE.Color(0xf4ecdf), p = new THREE.Vector3(), tg = new THREE.Vector3();
  const T0 = 4.2; let lastT = T0;
  function renderFrame(t) {
    lastT = t;
    reelL.rotation.z = -t * 1.1; reelR.rotation.z = -t * 1.7;
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.4);
    lampFace.material.emissiveIntensity = 1.0 + 0.5 * pulse; lampLight.intensity = 9 + 6 * pulse;
    let k = 0;
    for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) {
      const u = i / (N - 1); wavePath.getPointAt(u, p); wavePath.getTangentAt(u, tg);
      const env = Math.sin(Math.PI * Math.min(1, u * 1.05)) * Math.pow(1 - u, 0.8) * 1.4;
      const amp = env * (0.35 + 0.25 * Math.sin(t * 1.7 + s)), ph = u * 34 - t * 6 + s * Math.PI;
      const off = Math.sin(ph) * amp * (s ? 0.6 : 1) + Math.sin(ph * 0.37 + t) * amp * 0.3;
      p.x += -tg.y * off; p.y += tg.x * off; p.z += Math.cos(ph * 0.5) * amp * 0.3;
      tmp.position.copy(p); tmp.scale.setScalar((1 - u * 0.6) * (s ? 0.7 : 1)); tmp.updateMatrix();
      dots.setMatrixAt(k, tmp.matrix); col.copy(cWarm).lerp(cCream, u); dots.setColorAt(k, col); k++;
    }
    dots.instanceMatrix.needsUpdate = true; dots.instanceColor.needsUpdate = true;
    const cyc = t % 9, dir = mode.rtl ? 1 : -1;
    lines.forEach((m, i) => {
      const a = THREE.MathUtils.clamp((cyc - 0.6 - i * 1.1) / 0.9, 0, 1) * THREE.MathUtils.clamp((8.6 - cyc) / 0.6, 0, 1);
      m.material.opacity = a; m.position.x = lineBase[i].x + (1 - a) * 0.5 * dir;
    });
    card.position.y = cardBaseY + Math.sin(t * 0.9) * 0.05; card.rotation.z = (mode.rtl ? -1 : 1) * (0.03 + Math.sin(t * 0.7) * 0.01);
    const pa = dust.geometry.attributes.position.array;
    for (let i = 0; i < dustN; i++) { pa[i * 3 + 1] = ((dustY[i * 3 + 1] + 4.5 + t * 0.15) % 9) - 4.5; }
    dust.geometry.attributes.position.needsUpdate = true;
    camera.position.set(camBase.x + Math.sin(t * 0.15) * 0.45 + mxp * 0.9, camBase.y + Math.sin(t * 0.21) * 0.18 - myp * 0.6, camBase.z);
    camera.lookAt(look.x + mxp * 0.3, look.y, 0);
    composer.render();
  }

  let inView = true, raf = 0, clockStart = performance.now() - T0 * 1000, pausedAt = 0;
  const running = () => !RM && inView && (QA || document.visibilityState !== 'hidden');
  function loop(now) { raf = 0; renderFrame((now - clockStart) / 1000); schedule(); }
  function schedule() {
    if (running()) { if (!raf) { if (pausedAt) { clockStart += performance.now() - pausedAt; pausedAt = 0; } raf = requestAnimationFrame(loop); } }
    else if (!pausedAt) pausedAt = performance.now();
  }
  new IntersectionObserver((es) => { inView = es[0].isIntersecting; schedule(); }, { rootMargin: '80px' }).observe(stage);
  document.addEventListener('visibilitychange', schedule);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stage.classList.remove('is-3d'); cancelAnimationFrame(raf); raf = 0; inView = false; });
  new ResizeObserver(() => resize()).observe(stage);
  addEventListener('vn:lang', () => {
    drawLamp(); drawLines(); drawCard();
    if (isRTL() !== mode.rtl) { mode.rtl = null; resize(); } else renderFrame(lastT);
  });

  drawLamp(); drawLines(); drawCard();
  resize();
  stage.classList.add('is-3d');
  window.__hero3d = { renderer, get frameT() { return lastT; }, get running() { return !!raf; } };
  schedule();
}

start().catch((e) => { console.warn('hero3d unavailable', e && e.message); });
