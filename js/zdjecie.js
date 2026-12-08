/* Tryb pokazowy: naklada wybrane plytki na gotowe wizualizacje salonu (maska plaszczyzn + mapa swiatla + perspektywa).
   Liczy wszystko w przegladarce, wiec dziala bez klucza API i bez internetu. */
import { PLASZCZYZNY, plotno } from './wzory.js';

const cache = new Map();
let dane = null;

const obraz = (src) => new Promise((ok, zle) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => zle(new Error(src)); i.src = src; });
function piksele(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}

export function wczytajZdjecie(id) {
  if (!cache.has(id)) {
    const p = (async () => {
      dane = dane || fetch('assets/przyklady/przyklady.json').then((r) => r.json());
      const m = (await dane).find((x) => x.id === id), u = `assets/przyklady/${id}`;
      const [f, k, s] = await Promise.all([obraz(`${u}.webp`), obraz(`${u}-maska.webp`), obraz(`${u}-swiatlo.webp`)]);
      return { ...m, foto: f, px: piksele(f, m.w, m.h), maska: piksele(k, m.w, m.h), swiatlo: piksele(s, m.w, m.h) };
    })();
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id);
}

const oddech = () => new Promise((r) => setTimeout(r, 0));

/* ustaw = {podloga, sciany, akcent} (konfiguracje; brak = zostaje stara plytka). Zwraca canvas w rozmiarze zdjecia. */
export async function komponuj(id, ustaw) {
  const z = await wczytajZdjecie(id), { w, h, px, maska, swiatlo } = z;
  const out = new ImageData(new Uint8ClampedArray(px), w, h), o = out.data;
  for (let k = 0; k < 3; k++) {
    const cfg = ustaw[PLASZCZYZNY[k]];
    if (!cfg) continue;
    const H = z.hom[PLASZCZYZNY[k]], ref = z.ref[PLASZCZYZNY[k]];
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let y = 0; y < h; y += 6) for (let x = 0; x < w; x += 6) {
      if (maska[(y * w + x) * 4 + k] < 8) continue;
      const q = 1 / (H[6] * x + H[7] * y + H[8]), u = (H[0] * x + H[1] * y + H[2]) * q, v = (H[3] * x + H[4] * y + H[5]) * q;
      if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v;
    }
    x0 -= .08; y0 -= .08; x1 = Math.min(x1 + .08, x0 + 9); y1 = Math.min(y1 + .08, y0 + 9);
    const s = Math.min(420, 2600 / Math.max(x1 - x0, y1 - y0));
    const c = await plotno(cfg, x1 - x0, y1 - y0, s, x0, y0), cw = c.width, ch = c.height;
    const t = c.getContext('2d').getImageData(0, 0, cw, ch).data;
    const jas = cfg.wyk === 'poler' ? .95 : .9, gam = cfg.wyk === 'poler' ? 1.12 : 1;
    let t0 = performance.now();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, m = maska[i + k];
        if (m < 8) continue;
        let r = 0, g = 0, b = 0;
        for (let n = 0; n < 4; n++) {           // 4 probki na piksel, zeby fugi w oddali nie migotaly
          const sx = x - .25 + (n & 1) * .5, sy = y - .25 + (n >> 1) * .5, q = 1 / (H[6] * sx + H[7] * sy + H[8]);
          let u = ((H[0] * sx + H[1] * sy + H[2]) * q - x0) * s - .5, v = ((H[3] * sx + H[4] * sy + H[5]) * q - y0) * s - .5;
          u = u < 0 ? 0 : u > cw - 1.01 ? cw - 1.01 : u; v = v < 0 ? 0 : v > ch - 1.01 ? ch - 1.01 : v;
          const ui = u | 0, vi = v | 0, fu = u - ui, fv = v - vi, j = (vi * cw + ui) * 4, l = j + cw * 4;
          const A = (1 - fu) * (1 - fv), B = fu * (1 - fv), C = (1 - fu) * fv, D = fu * fv;
          r += t[j] * A + t[j + 4] * B + t[l] * C + t[l + 4] * D;
          g += t[j + 1] * A + t[j + 5] * B + t[l + 1] * C + t[l + 5] * D;
          b += t[j + 2] * A + t[j + 6] * B + t[l + 2] * C + t[l + 6] * D;
        }
        const sw = swiatlo[i] / 128, e = .25 * jas * (gam === 1 ? sw : Math.pow(sw, gam)), al = m / 255;
        const bl = sw > 1 ? (sw - 1) * 26 : 0;  // plama slonca rozjasnia tez ciemna plytke
        const R = r * e + bl, G = g * e + bl, B = b * e * .985 + bl * .85;
        if (m > 244) { o[i] = R; o[i + 1] = G; o[i + 2] = B; continue; }
        // brzeg przedmiotu: odejmujemy stara plytke, ktora przeswituje przez piksel, i dodajemy nowa
        o[i] += al * (R - ref[0] * sw); o[i + 1] += al * (G - ref[1] * sw); o[i + 2] += al * (B - ref[2] * sw);
      }
      if ((y & 15) === 15 && performance.now() - t0 > 14) { await oddech(); t0 = performance.now(); }
    }
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(out, 0, 0);
  return c;
}

/* Odslania nowy obraz kafel po kaflu, po przekatnej, jak przy ukladaniu. */
export function uloz(ctx, nowy, ms = 900) {
  const { width: w, height: h } = ctx.canvas;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { ctx.drawImage(nowy, 0, 0, w, h); return Promise.resolve(); }
  const kol = 12, b = w / kol, rz = Math.ceil(h / b), kx = nowy.width / w, zr = new Uint8Array(kol * rz), t0 = performance.now();
  return new Promise((ok) => {
    const klatka = (t) => {
      const q = Math.min(1, (t - t0) / ms) * (kol + rz);
      for (let y = 0; y < rz; y++) for (let x = 0; x < kol; x++) {
        const i = y * kol + x;
        if (zr[i] || x + (rz - 1 - y) >= q) continue;
        zr[i] = 1;
        const X = Math.floor(x * b), Y = Math.floor(y * b), B = Math.ceil(b) + 1, bw = Math.min(B, w - X), bh = Math.min(B, h - Y);
        if (bw > 0 && bh > 0) ctx.drawImage(nowy, X * kx, Y * kx, bw * kx, bh * kx, X, Y, bw, bh);
      }
      if (q < kol + rz) requestAnimationFrame(klatka); else { ctx.drawImage(nowy, 0, 0, w, h); ok(); }
    };
    requestAnimationFrame(klatka);
  });
}
