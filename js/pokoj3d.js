/* Podglad pomieszczenia: podloga i dwie sciany w prawdziwej skali. Renderuje tylko, gdy cos sie zmienilo. */
import * as T from './vendor/three.module.min.js';
import { plotno, PLASZCZYZNY } from './wzory.js';

const SZORST = { mat: .78, satyna: .36, poler: .13 };
const SWIATLO = {
  cieple: { niebo: '#fff6ea', ziemia: '#8f8270', glowne: '#ffeacf', punkt: '#ffd6a0', amb: 1.2, gl: 1.7, pk: 2.2 },
  zimne: { niebo: '#eef5ff', ziemia: '#7d848c', glowne: '#f4f8ff', punkt: '#dbe9ff', amb: 1.25, gl: 1.7, pk: 1.6 },
};

export function pokoj(canvas) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  r.shadowMap.enabled = true;
  r.shadowMap.type = T.PCFShadowMap;
  r.toneMapping = T.NeutralToneMapping; // wiernie trzyma kolor plytki
  r.toneMappingExposure = 1;
  const sc = new T.Scene(), kam = new T.PerspectiveCamera(42, 1, .1, 60);
  sc.background = new T.Color('#161616');

  // otoczenie do odbic: kilka jasnych paneli, bez zewnetrznych plikow HDR
  const en = new T.Scene(), pan = (c, i, x, y, z, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); en.add(m); };
  en.add(new T.Mesh(new T.SphereGeometry(12, 16, 12), new T.MeshBasicMaterial({ color: '#8d8780', side: T.BackSide })));
  pan('#ffffff', 7, 0, 8, 2, 5, 5); pan('#fff3e0', 5, 7, 3, 6, 3, 5); pan('#ffffff', 3, -5, 2, 8, 2, 5); pan('#3a3632', 1, 0, -6, 0, 14, 14);
  const pm = new T.PMREMGenerator(r);
  sc.environment = pm.fromScene(en, .03).texture;
  sc.environmentIntensity = .45;

  const hemi = new T.HemisphereLight(), gl = new T.DirectionalLight(), pk = new T.PointLight('#fff', 4, 6, 1.6);
  gl.castShadow = true; gl.shadow.mapSize.set(1024, 1024); gl.shadow.radius = 6; gl.shadow.bias = -.0005; gl.shadow.normalBias = .02;
  sc.add(hemi, gl, gl.target, pk);

  const M = (c, rough, metal = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, ...o });
  const biel = M('#f7f6f3', .16), zloto = M('#d4a24a', .25, 1), drewno = M('#7d5a38', .6), lustro = M('#e9eef0', .03, 1, { envMapIntensity: 2.2 });
  const plan = {};
  for (const k of PLASZCZYZNY) { plan[k] = new T.Mesh(new T.PlaneGeometry(1, 1), M('#ffffff', .5)); plan[k].receiveShadow = true; sc.add(plan[k]); }

  // sprzety: prosta wanna, szafka z umywalka, lustro i zlota bateria
  const sprz = new T.Group(); sc.add(sprz);
  const dod = (g, m, x, y, z, rod = sprz) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; rod.add(o); return o; };
  const lat = (p, n = 64) => new T.LatheGeometry(p.map(([x, y]) => new T.Vector2(x, y)), n);
  const wanna = new T.Group(), szafka = new T.Group(); sprz.add(wanna, szafka);
  const w = dod(lat([[0, 0], [.74, 0], [.8, .02], [.86, .2], [.95, .5], [1, .57], [1, .59], [.985, .6], [.95, .59], [.93, .55], [.86, .3], [.76, .14], [.6, .1], [0, .09]], 80), biel, 0, 0, 0, wanna);
  w.scale.set(.85, 1, .39); biel.side = T.DoubleSide;
  const rura = (pkt, gr, rod) => dod(new T.TubeGeometry(new T.CatmullRomCurve3(pkt.map((p) => new T.Vector3(...p)), false, 'catmullrom', .12), 60, gr, 12), zloto, 0, 0, 0, rod);
  rura([[.45, 0, -.46], [.45, .88, -.46], [.45, .95, -.42], [.45, .95, -.28], [.45, .88, -.25]], .014, wanna);
  dod(new T.CylinderGeometry(.045, .045, .012, 32), zloto, .45, .006, -.46, wanna);
  dod(new T.BoxGeometry(.46, .42, 1), drewno, .23, .6, 0, szafka);
  dod(new T.BoxGeometry(.48, .03, 1.02), M('#1a1a1a', .35), .24, .825, 0, szafka);
  dod(new T.BoxGeometry(.006, .012, .9), zloto, .463, .6, 0, szafka);
  dod(lat([[0, 0], [.13, 0], [.17, .03], [.2, .12], [.2, .135], [.19, .135], [.16, .04], [.1, .02], [0, .02]]), biel, .25, .84, 0, szafka);
  rura([[.045, .84, 0], [.045, 1.1, 0], [.06, 1.135, 0], [.16, 1.135, 0], [.175, 1.11, 0]], .011, szafka);
  const l1 = dod(new T.CylinderGeometry(.4, .4, .02, 72), zloto, .015, 1.62, 0, szafka), l2 = dod(new T.CylinderGeometry(.385, .385, .022, 72), lustro, .017, 1.62, 0, szafka);
  l1.rotation.z = l2.rotation.z = Math.PI / 2; l2.castShadow = false;

  let wym = { dl: 3, sz: 2.2, wy: 2.5 }, obrot = 0, pion = 0, czeka = 0, wersja = {}, zywy = true;
  const rysuj = () => { czeka = 0; if (zywy) r.render(sc, kam); };
  const odswiez = () => { if (!czeka) czeka = requestAnimationFrame(rysuj); };

  function kamera() {
    const { dl, sz, wy } = wym, as = kam.aspect, cel = new T.Vector3(dl * .44, wy * .42, sz * .3);
    const tg = Math.tan(kam.fov * Math.PI / 360), R = Math.max((wy * .6) / tg, (Math.hypot(dl, sz) * .5) / (tg * as)) + sz * .55;
    const az = .42 + obrot, el = .16 + pion;
    kam.position.set(cel.x + R * Math.sin(az) * Math.cos(el), cel.y + R * Math.sin(el), cel.z + R * Math.cos(az) * Math.cos(el));
    kam.lookAt(cel);
  }
  function ustawWymiary(n) {
    wym = n;
    const { dl, sz, wy } = n;
    plan.podloga.scale.set(dl, sz, 1); plan.podloga.rotation.x = -Math.PI / 2; plan.podloga.position.set(dl / 2, 0, sz / 2);
    plan.akcent.scale.set(dl, wy, 1); plan.akcent.position.set(dl / 2, wy / 2, 0);
    plan.sciany.scale.set(sz, wy, 1); plan.sciany.rotation.y = Math.PI / 2; plan.sciany.position.set(0, wy / 2, sz / 2);
    wanna.visible = dl >= 2.3 && sz >= 1.3; wanna.position.set(Math.min(dl - .95, dl * .64), 0, .56);
    szafka.visible = sz >= 1.5 && wy >= 2.05; szafka.position.set(0, 0, Math.min(sz - .55, sz * .62));
    gl.position.set(dl * .9, wy * 1.7, sz + 2.6); gl.target.position.set(dl * .35, .3, sz * .2);
    const o = gl.shadow.camera, m = Math.max(dl, sz, wy) * .95; o.left = -m; o.right = m; o.top = m; o.bottom = -m; o.near = .5; o.far = 24; o.updateProjectionMatrix();
    pk.position.set(dl * .12, wy * .72, sz * .62);
    kamera(); odswiez();
  }
  function ustawSwiatlo(k) {
    const s = SWIATLO[k]; hemi.color.set(s.niebo); hemi.groundColor.set(s.ziemia); hemi.intensity = s.amb; gl.color.set(s.glowne); gl.intensity = s.gl; pk.color.set(s.punkt); pk.intensity = s.pk; odswiez();
  }
  const rozmiar = { podloga: () => [wym.dl, wym.sz], sciany: () => [wym.sz, wym.wy], akcent: () => [wym.dl, wym.wy] };
  async function ustawPlytke(k, cfg) {
    const v = wersja[k] = (wersja[k] || 0) + 1, [a, b] = rozmiar[k](), max = Math.min(2048, r.capabilities.maxTextureSize);
    const c = await plotno(cfg, a, b, Math.min(560, max / Math.max(a, b)));
    if (v !== wersja[k] || !zywy) return;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    const m = plan[k].material; m.map?.dispose(); m.map = t; m.roughness = SZORST[cfg.wyk]; m.envMapIntensity = cfg.wyk === 'poler' ? 1.25 : .8; m.needsUpdate = true; odswiez();
  }
  function rozm() {
    const b = canvas.parentElement.getBoundingClientRect(); if (!b.width || !b.height) return;
    r.setSize(b.width, b.height, false); kam.aspect = b.width / b.height; kam.updateProjectionMatrix(); kamera(); odswiez();
  }
  new ResizeObserver(rozm).observe(canvas.parentElement);

  let lap = null;
  canvas.addEventListener('pointerdown', (e) => { lap = [e.clientX, e.clientY, obrot, pion]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (lap) obroc(lap[2] - (e.clientX - lap[0]) * .004, lap[3] + (e.clientY - lap[1]) * .003); });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { lap = null; });
  function obroc(o, p) { obrot = Math.min(.75, Math.max(-.32, o)); pion = Math.min(.5, Math.max(-.12, p)); kamera(); odswiez(); }
  canvas.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-.08, 0], ArrowRight: [.08, 0], ArrowUp: [0, .06], ArrowDown: [0, -.06] }[e.key];
    if (d) { e.preventDefault(); obroc(obrot + d[0], pion + d[1]); }
  });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); zywy = false; canvas.dispatchEvent(new CustomEvent('brak3d', { bubbles: true })); });

  rozm();
  return { ustawWymiary, ustawSwiatlo, ustawPlytke, klatka() { r.render(sc, kam); return canvas; } };
}
