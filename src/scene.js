// The 3D world: a white Korea in a pastel sea, with names as movable type blocks.
// Colour rule: the two tones are blush pink and sky blue, always pastel. Strong red and blue on a map of Korea read as party colours.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clack, pluck, splash as splashSound, thud } from './sound.js';

const BASE = 0.5; // resting height of the land above the sea
const LEAN = 0.34;
const DEEP = 5; // land continues below the sea so provinces can rise
const at = (lon, lat) => [(lon - 127.7) * 3.607, -(lat - 35.9) * 4.438];

// Where each province's block stands. The Seoul and Daejeon areas are spread so blocks stay readable.
export const ANCHOR = {
  서울: at(126.98, 37.66), 인천: at(126.45, 37.5), 경기: at(127.5, 37.2), 강원: at(128.4, 37.7),
  충북: at(127.95, 36.85), 충남: at(126.62, 36.45), 세종: at(127.18, 36.7), 대전: at(127.48, 36.22),
  전북: at(127.1, 35.66), 광주: at(126.7, 35.16), 전남: at(127.2, 34.8), 경북: at(128.85, 36.5),
  대구: at(128.52, 35.9), 울산: at(129.26, 35.66), 부산: at(129.0, 35.12), 경남: at(128.18, 35.3), 제주: at(126.55, 33.36),
};
// Ten places for the national top ten, strongest near the middle.
export const NATIONAL = [
  ['충북', 127.85, 36.75], ['경기', 127.2, 37.3], ['경북', 128.8, 36.45], ['강원', 128.4, 37.75], ['전북', 127.15, 35.75],
  ['경남', 128.3, 35.4], ['충남', 126.7, 36.5], ['전남', 126.85, 34.85], ['부산', 129.05, 35.25], ['제주', 126.55, 33.38],
].map(([region, lon, lat]) => ({ region, pos: at(lon, lat) }));

const PEAKS = [
  ['강원', 128.3, 38.25, 1], ['강원', 128.46, 38.1, 1.25], ['강원', 128.62, 37.92, 1], ['강원', 128.72, 37.62, 0.95],
  ['강원', 128.9, 37.42, 1], ['강원', 128.95, 37.2, 1.1], ['경북', 128.85, 37.02, 1.05], ['경북', 128.55, 36.9, 1],
  ['충북', 128.25, 36.88, 0.9], ['충북', 128.02, 36.72, 0.8], ['경북', 127.98, 36.45, 0.9], ['경북', 128.0, 36.15, 0.75],
  ['전북', 127.72, 35.88, 1.05], ['전북', 127.58, 35.62, 0.9], ['전남', 127.55, 35.28, 1.15], ['경남', 127.78, 35.32, 1.2],
  ['경북', 129.12, 36.75, 0.7], ['경북', 129.2, 36.2, 0.7], ['강원', 128.05, 38.0, 0.8], ['경기', 127.5, 37.95, 0.7],
];

const ease = {
  out: t => 1 - (1 - t) ** 3,
  inOut: t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  in: t => t ** 3,
  back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
};

export function createWorld({ canvas, labels, map, reduced, onPick, onHover }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 60, 130);
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 260);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true, dampingFactor: 0.08, minDistance: 9, maxDistance: 85, minPolarAngle: 0.15, maxPolarAngle: 1.15,
    minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9, screenSpacePanning: false,
  });

  const hemi = new THREE.HemisphereLight(0xffffff, 0x9fbfb2, 1.75);
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.1);
  sun.position.set(-14, 26, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun);

  /* ---------- tweens ---------- */
  const tweens = new Set();
  function tween(ms, step, { delay = 0, curve = ease.out, done } = {}) {
    if (reduced()) ms = delay = 0;
    const t = { start: performance.now() + delay, ms, step, curve, done };
    tweens.add(t);
    return () => tweens.delete(t);
  }
  function runTweens(now) {
    for (const t of [...tweens]) {
      if (now < t.start) continue;
      const k = t.ms ? Math.min(1, (now - t.start) / t.ms) : 1;
      t.step(t.curve(k), k);
      if (k >= 1) { tweens.delete(t); t.done?.(); }
    }
  }

  /* ---------- palette ---------- */
  const pal = {};
  const landMats = {}, tints = {};
  const seaMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 });
  const lineMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.75 });
  const plinthMat = new THREE.MeshStandardMaterial({ roughness: 0.35 });
  const peakMat = new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true });
  const rimMat = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  function palette() {
    const css = getComputedStyle(document.documentElement);
    for (const k of ['sea', 'fog', 'crack', 'land', 'line', 'peak', 'girl', 'boy', 'glyph', 'seaname', 'rare', 'girl-deep', 'boy-deep']) pal[k] = css.getPropertyValue('--' + k).trim();
    const night = css.getPropertyValue('--night').trim() === '1';
    scene.background = new THREE.Color(pal.fog);
    scene.fog.color.set(pal.fog);
    seaMat.color.set('#ffffff');
    seaMat.map?.dispose();
    seaMat.map = crackle(pal.sea, pal.crack);
    seaMat.needsUpdate = true;
    lineMat.color.set(pal.line);
    plinthMat.color.set(pal.land);
    peakMat.color.set(pal.peak);
    rimMat.color.set(pal.line);
    hemi.intensity = night ? 1.15 : 1.75;
    sun.intensity = night ? 1.5 : 2.1;
    for (const r in landMats) paintRegion(r);
  }
  function paintRegion(r) {
    const t = tints[r];
    landMats[r].color.set(pal.land).lerp(new THREE.Color(t.color || pal.land), t.amount);
  }

  // Fine glaze crackle on the water: thin lines where two nearest glaze cells meet.
  function crackle(base, line) {
    const n = 512, cells = 64, cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const c = cv.getContext('2d');
    c.fillStyle = base;
    c.fillRect(0, 0, n, n);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const pts = Array.from({ length: cells }, () => [rnd() * n, rnd() * n]);
    const img = c.getImageData(0, 0, n, n), px = img.data, l = new THREE.Color(line), rgb = [l.r, l.g, l.b].map(v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let a = 1e9, b = 1e9, ax = 0, ay = 0, bx = 0, by = 0;
      for (const p of pts) {
        let dx = p[0] - x, dy = p[1] - y;
        if (dx > n / 2) dx -= n; else if (dx < -n / 2) dx += n;
        if (dy > n / 2) dy -= n; else if (dy < -n / 2) dy += n;
        const q = dx * dx + dy * dy;
        if (q < a) { b = a; bx = ax; by = ay; a = q; ax = dx; ay = dy; } else if (q < b) { b = q; bx = dx; by = dy; }
      }
      const edge = Math.max(0, 1 - (b - a) / (2 * Math.hypot(ax - bx, ay - by)) / 1.1) * 0.55; // distance to the shared border
      if (edge) { const i = (y * n + x) * 4; for (let k = 0; k < 3; k++) px[i + k] += (rgb[k] - px[i + k]) * edge; }
    }
    c.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(18, 18);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  /* ---------- sea and land ---------- */
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), seaMat);
  sea.receiveShadow = true;
  scene.add(sea);

  const regions = {};
  const pickable = [];
  for (const [name, polys] of Object.entries(map)) {
    const g = new THREE.Group();
    landMats[name] = new THREE.MeshStandardMaterial({ roughness: 0.42 });
    tints[name] = { color: null, amount: 0 };
    for (const [outer, ...holes] of polys) {
      const shape = new THREE.Shape(outer.map(p => new THREE.Vector2(...p)));
      shape.holes = holes.map(h => new THREE.Path(h.map(p => new THREE.Vector2(...p))));
      const small = outer.length < 8;
      const geo = new THREE.ExtrudeGeometry(shape, { depth: DEEP, curveSegments: 1, bevelEnabled: !small, bevelThickness: 0.05, bevelSize: 0.045, bevelOffset: -0.05, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2).translate(0, BASE - DEEP - 0.05, 0);
      const mesh = new THREE.Mesh(geo, landMats[name]);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.region = name;
      g.add(mesh);
      pickable.push(mesh);
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(outer.map(([x, y]) => new THREE.Vector3(x, BASE + 0.012, -y))), lineMat);
      g.add(line);
    }
    scene.add(g);
    regions[name] = { group: g, lift: 0, stop: null };
  }
  const cone = new THREE.ConeGeometry(0.34, 0.62, 5).translate(0, 0.31, 0);
  for (const [r, lon, lat, s] of PEAKS) {
    const [x, z] = at(lon, lat);
    for (const [dx, dz, k] of [[0, 0, 1], [0.3, 0.16, 0.62], [-0.26, 0.2, 0.55]]) {
      const m = new THREE.Mesh(cone, peakMat);
      m.position.set(x + dx * s, BASE, z + dz * s);
      m.scale.setScalar(s * k);
      m.rotation.y = x * 7 + dx * 9;
      m.castShadow = true;
      regions[r].group.add(m);
    }
  }
  // Dokdo is far too small to see at scale, so its two islets are drawn as rocks at their true position.
  for (const [dx, s] of [[-0.12, 0.7], [0.14, 0.55]]) {
    const m = new THREE.Mesh(cone, plinthMat);
    m.position.set(15.05 + dx, 0, -5.95);
    m.scale.setScalar(s);
    m.castShadow = true;
    scene.add(m);
  }

  // Sea names, brushed flat on the water.
  const seaNames = [['동해', 10.4, -2.2], ['서해', -9.6, 1.6], ['남해', 3.4, 9.6]].map(([text, x, z]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }));
    m.position.set(x, 0.02, z);
    m.userData.text = text;
    scene.add(m);
    return m;
  });
  function paintSeaNames() {
    for (const m of seaNames) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 256;
      const c = cv.getContext('2d');
      c.fillStyle = pal.seaname;
      c.font = '600 190px Hahmlet, "Apple SD Gothic Neo", "Malgun Gothic", serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(m.userData.text, 256, 136);
      m.material.map?.dispose();
      m.material.map = new THREE.CanvasTexture(cv);
      m.material.map.colorSpace = THREE.SRGBColorSpace;
      m.material.map.anisotropy = 8;
      m.material.needsUpdate = true;
    }
  }

  function setRegions(spec, { stagger = 0 } = {}) {
    for (const [name, r] of Object.entries(regions)) {
      const { lift = 0, color = null, amount = 0, delay = 0 } = spec(name) || {};
      r.stop?.();
      r.target = lift;
      const from = r.lift, t = tints[name], a0 = t.amount, c0 = new THREE.Color(landMats[name].color);
      if (color) t.color = color;
      t.amount = amount;
      const c1 = new THREE.Color(pal.land).lerp(new THREE.Color(color || pal.land), amount);
      if (Math.abs(from - lift) < 0.001 && a0 === amount && c0.equals(c1)) continue;
      r.stop = tween(620, (k, raw) => {
        r.lift = r.group.position.y = from + (lift - from) * k;
        landMats[name].color.copy(c0).lerp(c1, raw);
      }, { delay: delay + stagger, curve: ease.back });
    }
  }

  /* ---------- type blocks ---------- */
  const cube = new RoundedBoxGeometry(1, 1, 1, 3, 0.09);
  const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.05);
  const faces = new Map();
  function face(ch, tone) {
    const key = ch + tone;
    if (faces.has(key)) return faces.get(key);
    if (faces.size > 160) dropUnusedFaces();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.32 });
    mat.userData = { ch, tone };
    faces.set(key, mat);
    drawFace(mat);
    return mat;
  }
  function dropUnusedFaces() {
    const used = new Set();
    scene.traverse(o => [o.material].flat().forEach(m => m && used.add(m)));
    for (const [k, m] of faces) if (!used.has(m)) { m.map?.dispose(); m.dispose(); faces.delete(k); }
  }
  function drawFace(mat) {
    const { ch, tone } = mat.userData, n = 256, cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const c = cv.getContext('2d');
    c.fillStyle = pal[tone];
    c.fillRect(0, 0, n, n);
    const plain = tone === 'rare'; // rare names stay white, with only a thin frame
    c.strokeStyle = plain ? pal.line : 'rgba(255,255,255,.75)';
    c.lineWidth = 4;
    c.strokeRect(20, 20, n - 40, n - 40);
    if (!ch) return finish();
    c.fillStyle = pal.glyph;
    c.font = `800 172px Hahmlet, "Apple SD Gothic Neo", "Malgun Gothic", serif`;
    c.textAlign = 'center';
    const m = c.measureText(ch);
    c.fillText(ch, n / 2, n / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    finish();
    function finish() {
      mat.map?.dispose();
      mat.map = new THREE.CanvasTexture(cv);
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.anisotropy = 8;
      mat.needsUpdate = true;
    }
  }
  const redrawFaces = () => { faces.forEach(drawFace); paintSeaNames(); };

  function typeBlock(name, tone, { size, across = false }) {
    const g = new THREE.Group(), n = name.length;
    [...name].forEach((ch, i) => {
      const side = face(ch, tone), plain = face('', tone);
      const m = new THREE.Mesh(cube, [side, side, plain, plain, side, side]);
      m.scale.setScalar(size);
      m.castShadow = m.receiveShadow = true;
      if (across) m.position.x = (i - (n - 1) / 2) * size * 1.06;
      else m.position.y = (n - 1 - i + 0.5) * size * 1.02;
      g.add(m);
    });
    if (!across) g.rotation.x = -LEAN; // lean back so the letters face the viewer
    return g;
  }

  const stacks = new Map(); // key -> { group, body, spec }
  function setBlocks(list, { gap = 45 } = {}) {
    const keep = new Set(list.map(s => s.key));
    for (const [key, s] of stacks) if (!keep.has(key)) dropStack(key, s);
    list.forEach((spec, i) => {
      const old = stacks.get(spec.key);
      if (old && old.spec.name === spec.name && old.spec.tone === spec.tone && old.spec.size === spec.size) {
        const h0 = old.spec.height || 0, h1 = spec.height || 0;
        old.spec = spec;
        if (h0 !== h1) tween(420, k => setHeight(old, h0 + (h1 - h0) * k));
        return;
      }
      if (old) dropStack(spec.key, old);
      const group = new THREE.Group(), body = typeBlock(spec.name, spec.tone, spec);
      const s = { group, body, spec, plinth: null };
      if (spec.height) {
        s.plinth = new THREE.Mesh(box, plinthMat);
        s.plinth.castShadow = s.plinth.receiveShadow = true;
        group.add(s.plinth);
      }
      group.add(body);
      group.position.set(spec.x, BASE + (spec.y || 0), spec.z);
      setHeight(s, spec.height || 0);
      group.traverse(o => { if (o.isMesh) o.userData.stack = spec.key; });
      regions[spec.region].group.add(group);
      stacks.set(spec.key, s);
      const rest = body.position.y;
      group.visible = false;
      tween(560, (k, raw) => {
        group.visible = true;
        // fall, then one short bounce
        const y = raw < 0.62 ? 1 - (raw / 0.62) ** 2 : 0.07 * Math.sin(((raw - 0.62) / 0.38) * Math.PI);
        body.position.y = rest + y * 9;
        if (raw >= 0.62 && !s.hit) { s.hit = true; clack(0.5); }
      }, { delay: 60 + i * gap, curve: t => t });
    });
  }
  function setHeight(s, h) {
    if (s.plinth) {
      const w = s.spec.size * 1.12;
      s.plinth.scale.set(w, Math.max(h, 0.02), w);
      s.plinth.position.y = h / 2;
    }
    s.body.position.y = h + s.spec.size * 0.5 * Math.sin(LEAN);
  }
  function dropStack(key, s) {
    stacks.delete(key);
    s.group.traverse(o => { delete o.userData.stack; });
    tween(260, k => { s.group.scale.setScalar(Math.max(0.001, 1 - k)); s.group.position.y = BASE + (s.spec.y || 0) - k * 0.4; }, { curve: ease.in, done: () => s.group.removeFromParent() });
  }

  // A shallow dish that carries one province's ten blocks.
  const dish = new THREE.Group();
  {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.86, 0.22, 72), plinthMat);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.985, 0.012, 8, 96).rotateX(Math.PI / 2), rimMat);
    plate.position.y = 0.11;
    rim.position.y = 0.225;
    plate.castShadow = plate.receiveShadow = true;
    dish.add(plate, rim);
    dish.visible = false;
  }
  function setDish(region) {
    if (!region) { dish.visible = false; return; }
    const [x, z] = ANCHOR[region];
    regions[region].group.add(dish);
    dish.position.set(x, BASE, z);
    const fresh = !dish.visible;
    dish.visible = true;
    if (fresh) tween(420, k => dish.scale.set(4.5 * k + 0.001, 1, 4.4 * k + 0.001), { curve: ease.out });
    else dish.scale.set(4.5, 1, 4.4);
  }

  /* ---------- held names ("heroes") and threads ---------- */
  const heroes = new Map(); // slot -> { group, name, home }
  const threadGroup = new THREE.Group();
  scene.add(threadGroup);
  let portrait = false;
  function slotPos(slot) {
    const p = portrait
      ? { center: [-7.6, 3.6, -8.6], left: [-3.9, 4.2, -13.6], right: [4.5, 4.2, -13.6] }
      : { center: [-10.6, 4, -6.4], left: [-10.6, 4, 1.6], right: [11.6, 4, 2.6] };
    return new THREE.Vector3(...p[slot]);
  }
  const slotSize = slot => (portrait ? (slot === 'center' ? 2.1 : 1.95) : slot === 'center' ? 2.5 : 2.3);

  function hold(slot, name, tone, fromKey) {
    const old = heroes.get(slot);
    if (old?.name === name && old.tone === tone) return;
    if (old) release(slot);
    const size = Math.min(slotSize(slot), 5.4 / name.length);
    const group = typeBlock(name, tone, { size, across: true });
    const home = slotPos(slot), from = home.clone().add(new THREE.Vector3(0, 9, 0));
    let s0 = 1;
    const src = fromKey && stacks.get(fromKey);
    if (src) { src.group.getWorldPosition(from); from.y += 1.5; s0 = 0.35; }
    group.position.copy(from);
    group.scale.setScalar(s0);
    scene.add(group);
    const h = { group, name, tone, home, ready: false, phase: Math.random() * 6 };
    heroes.set(slot, h);
    tween(720, (k, raw) => {
      group.position.lerpVectors(from, home, k);
      group.position.y += Math.sin(raw * Math.PI) * 2.2;
      group.scale.setScalar(s0 + (1 - s0) * k);
      group.rotation.y = (1 - k) * Math.PI * 2;
    }, { curve: ease.inOut, done: () => { h.ready = true; clack(); } });
  }
  function release(slot, { drown = false } = {}) {
    const h = heroes.get(slot);
    if (!h) return;
    heroes.delete(slot);
    const p = h.group.position.clone();
    if (drown) {
      tween(520, k => {
        h.group.position.y = p.y - (p.y + 3) * k;
        h.group.rotation.z = k * 0.9;
        h.group.rotation.x = k * 0.7;
      }, { curve: ease.in, done: () => h.group.removeFromParent() });
      tween(1, () => {}, { delay: 360, done: () => { splashSound(); ripple(p.x, p.z); } });
    } else tween(300, k => { h.group.scale.setScalar(Math.max(0.001, 1 - k)); h.group.position.y = p.y + k * 3; }, { done: () => h.group.removeFromParent() });
  }
  function releaseAll() { for (const s of [...heroes.keys()]) release(s); setThreads([]); }

  function ripple(x, z, max = 6, y = 0.03) {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: pal.land, transparent: true, opacity: 0.9, depthWrite: false }));
      m.position.set(x, y, z);
      m.scale.setScalar(0.01);
      scene.add(m);
      tween(1300, k => { m.scale.setScalar(0.2 + max * k); m.material.opacity = 0.85 * (1 - k); }, { delay: i * 170, done: () => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } });
    }
  }

  let threadRun = 0;
  function setThreads(list) {
    threadRun++;
    const run = threadRun;
    for (const m of [...threadGroup.children]) { m.removeFromParent(); m.geometry.dispose(); }
    list.forEach(({ slot, region, tone, delay, width = 0.05, step }) => {
      const [x, z] = ANCHOR[region], a = slotPos(slot), b = new THREE.Vector3(x, BASE + (regions[region].target || 0), z);
      a.y -= 1.2;
      const mid = a.clone().lerp(b, 0.55);
      mid.y += 2.2 + a.distanceTo(b) * 0.16;
      const geo = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 48, width, 6);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: pal[tone + '-deep'], roughness: 0.5 }));
      const total = geo.index.count;
      geo.setDrawRange(0, 0);
      threadGroup.add(mesh);
      tween(460, k => geo.setDrawRange(0, Math.floor((total * k) / 36) * 36), { delay, curve: ease.inOut, done: () => { if (run === threadRun && step != null) pluck(step, 0.7); } });
    });
  }

  function stamp(slot, done) {
    const h = heroes.get(slot);
    if (!h) return done();
    h.ready = false;
    setThreads([]);
    const from = h.group.position.clone(), up = new THREE.Vector3(0.6, 11, 0), down = new THREE.Vector3(0.6, 1.9, 0);
    tween(620, k => { h.group.position.lerpVectors(from, up, k); h.group.rotation.set(k * (Math.PI / 2), 0, 0); }, {
      curve: ease.inOut,
      done: () => tween(200, k => h.group.position.lerpVectors(up, down, k), {
        curve: ease.in,
        done: () => {
          thud();
          ripple(0.6, 0, 20, BASE + 0.1);
          for (const [name, r] of Object.entries(regions)) {
            const [x, z] = ANCHOR[name], base = r.lift;
            tween(520, (k, raw) => { r.group.position.y = base - Math.sin(raw * Math.PI * 2) * 0.55 * (1 - raw); }, { delay: Math.hypot(x, z) * 26 });
          }
          tween(1, () => {}, { delay: 760, done });
        },
      }),
    });
  }

  /* ---------- labels: real buttons that follow the map ---------- */
  const tags = new Map();
  function setLabels(list) {
    const keep = new Set(list.map(l => l.key));
    for (const [k, t] of tags) if (!keep.has(k)) { t.el.remove(); tags.delete(k); }
    for (const l of list) {
      let t = tags.get(l.key);
      if (!t) {
        const el = document.createElement(l.onClick ? 'button' : 'span');
        el.className = 'tag';
        labels.append(el);
        t = { el };
        tags.set(l.key, t);
      }
      t.spec = l;
      t.el.className = 'tag ' + (l.cls || '');
      t.el.replaceChildren(...[l.text, l.sub].filter(Boolean).map((s, i) => { const e = document.createElement(i ? 'small' : 'b'); e.textContent = s; return e; }));
      if (l.aria) t.el.setAttribute('aria-label', l.aria);
      if (l.onClick) t.el.onclick = l.onClick;
    }
  }
  const v = new THREE.Vector3();
  function placeLabels() {
    for (const { el, spec } of tags.values()) {
      v.set(spec.x, BASE + (spec.y || 0) + (spec.region ? regions[spec.region].group.position.y : -BASE), spec.z).project(camera);
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      const off = v.z > 1 || x < 4 || x > W - 4 || y < 4 || y > H - 4;
      el.style.visibility = off ? 'hidden' : '';
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${spec.dx ?? -50}%,${spec.dy ?? 0}%)`;
    }
  }

  /* ---------- camera ---------- */
  let W = 1, H = 1, shift = { x: 0, y: 0 }, inset = { top: 0, right: 0, bottom: 0, left: 0 }, view = null, stopCam = null;
  const VIEWS = {
    map: () => ({ c: [0.5, 0, 0.35], w: portrait ? 13.2 : 16, h: 21, el: 0.96 }),
    name: () => ({ c: portrait ? [-1.2, 0, -0.2] : [-1.6, 0, 0.2], w: portrait ? 17.5 : 23, h: portrait ? 22 : 23, el: 0.93 }),
    duel: () => ({ c: portrait ? [0.4, 0, -2.2] : [0.6, 0, -0.2], w: portrait ? 13 : 28, h: portrait ? 26 : 21.5, el: 0.93 }),
    region: r => ({ c: [ANCHOR[r][0], 2.5, ANCHOR[r][1] - 0.3], w: 9.6, h: 9, el: 0.86 }),
  };
  function look(name, arg, instant) {
    view = [name, arg];
    const { c, w, h, el } = VIEWS[name](arg);
    const freeW = Math.max(200, W - inset.left - inset.right), freeH = Math.max(160, H - inset.top - inset.bottom);
    const t = Math.tan((camera.fov * Math.PI) / 360) * 2; // visible height per unit of distance, full canvas
    const dist = Math.max(h / (t * (freeH / H)), w / (t * camera.aspect * (freeW / W)));
    const target = new THREE.Vector3(...c), pos = target.clone().add(new THREE.Vector3(0, Math.sin(el), Math.cos(el)).multiplyScalar(dist));
    const goal = { x: (inset.right - inset.left) / 2, y: (inset.bottom - inset.top) / 2 };
    const p0 = camera.position.clone(), t0 = controls.target.clone(), s0 = { ...shift };
    stopCam?.();
    const step = k => {
      camera.position.lerpVectors(p0, pos, k);
      controls.target.lerpVectors(t0, target, k);
      shift.x = s0.x + (goal.x - s0.x) * k;
      shift.y = s0.y + (goal.y - s0.y) * k;
      camera.setViewOffset(W, H, shift.x, shift.y, W, H);
    };
    if (instant) step(1);
    else stopCam = tween(950, step, { curve: ease.inOut });
  }
  controls.addEventListener('start', () => stopCam?.());
  function resize() {
    W = canvas.clientWidth || 1;
    H = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    portrait = W / H < 0.95;
    camera.updateProjectionMatrix();
    for (const [slot, h] of heroes) { h.home = slotPos(slot); if (h.ready) h.group.position.copy(h.home); }
    if (view) look(...view, true);
  }

  /* ---------- picking ---------- */
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let down = null, hovered = null, pointer = { x: 0, y: 0 };
  function hit(e) {
    const b = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const targets = [...[...stacks.values()].map(s => s.group), ...[...heroes.values()].map(h => h.group), ...pickable];
    for (const i of ray.intersectObjects(targets, true)) {
      if (i.object.userData.stack) return { stack: i.object.userData.stack };
      for (const [slot, h] of heroes) if (i.object.parent === h.group) return { hero: slot };
      if (i.object.userData.region) return { region: i.object.userData.region };
    }
    return null;
  }
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => {
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7) { const h = hit(e); if (h) onPick(h.stack ? { ...h, spec: stacks.get(h.stack).spec } : h); }
    down = null;
  });
  canvas.addEventListener('pointermove', e => {
    pointer = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 };
    if (e.buttons || e.pointerType === 'touch') return;
    const h = hit(e), key = h?.stack || null;
    canvas.style.cursor = h ? 'pointer' : 'grab';
    if (key !== hovered) {
      hovered = key;
      onHover(key ? stacks.get(key).spec : null, e);
    } else if (key) onHover(stacks.get(key).spec, e);
  });
  canvas.addEventListener('pointerleave', () => { hovered = null; onHover(null); });

  /* ---------- loop ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    runTweens(now);
    controls.update();
    const still = reduced();
    for (const h of heroes.values()) if (h.ready && !still) {
      h.group.position.y = h.home.y + Math.sin(now / 900 + h.phase) * 0.16;
      h.group.rotation.y += (pointer.x * 0.7 - h.group.rotation.y) * 0.06;
      h.group.rotation.x += (pointer.y * 0.35 - 0.12 - h.group.rotation.x) * 0.06;
    }
    for (const [key, s] of stacks) {
      const want = key === hovered ? 1.12 : 1;
      s.body.scale.x += (want - s.body.scale.x) * 0.25;
      s.body.scale.y = s.body.scale.z = s.body.scale.x;
    }
    renderer.render(scene, camera);
    placeLabels();
  }

  palette();
  paintSeaNames();
  resize();
  new ResizeObserver(resize).observe(canvas);
  requestAnimationFrame(frame);

  return {
    setBlocks, setRegions, setLabels, setDish, setThreads, hold, release, releaseAll, stamp, look, redrawFaces,
    setInset(i) { inset = { top: 0, right: 0, bottom: 0, left: 0, ...i }; },
    repaint() { palette(); redrawFaces(); },
    get pal() { return pal; },
    get portrait() { return portrait; },
  };
}
