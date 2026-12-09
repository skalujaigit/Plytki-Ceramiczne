/* Katalog i rysowanie ulozonych plytek (przeniesione z dema). Arkusze plytek bundluje Vite, katalog jest importowany. */
import katalog from '../dane/plytki.json';

export const PLASZCZYZNY = ['podloga', 'sciany', 'akcent'];
export const K = katalog;
const ADRESY = import.meta.glob('../obrazy/plytki/*.webp', { eager: true, query: '?url', import: 'default' });
const MINI = import.meta.glob('../obrazy/narzedzia/mini/*.webp', { eager: true, query: '?url', import: 'default' });
export const miniatura = (id) => MINI[`../obrazy/narzedzia/mini/${id}.webp`];
const arkusze = new Map();
export const plytka = (id) => K.plytki.find((p) => p.id === id);

export function arkusz(nazwa) {
  if (!arkusze.has(nazwa)) {
    const p = new Promise((ok, zle) => {
      const i = new Image();
      i.decoding = 'async';
      i.onload = () => ok(i);
      i.onerror = () => { arkusze.delete(nazwa); zle(new Error('arkusz ' + nazwa)); };
      i.src = ADRESY[`../obrazy/plytki/${nazwa}.webp`];
    });
    arkusze.set(nazwa, p);
  }
  return arkusze.get(nazwa);
}

/* Uklady, ktore maja sens dla danego formatu. */
export function dozwoloneUklady(formatId) {
  const f = K.formaty[formatId];
  if (f.ksztalt) return ['prosty'];
  return f.a === f.b ? ['prosty', 'cegielka2', 'karo', 'szachownica'] : ['prosty', 'cegielka2', 'cegielka3', 'pionowo', 'jodelka', 'karo', 'szachownica'];
}
/* Druga plytka do szachownicy: inna niz pierwsza, w tym samym formacie. */
export const drugieDo = (cfg) => K.plytki.filter((p) => p.id !== cfg.plytka && p.formaty.includes(cfg.format));

/* Poprawia konfiguracje tak, zeby zawsze byla wykonalna (np. po zmianie plytki albo z recznie zmienionego linku). */
export function napraw(c) {
  const p = plytka(c.plytka) || K.plytki[0];
  const o = { plytka: p.id };
  o.format = p.formaty.includes(c.format) ? c.format : p.formaty[0];
  o.uklad = dozwoloneUklady(o.format).includes(c.uklad) ? c.uklad : 'prosty';
  o.fuga = K.fugi[c.fuga] ? c.fuga : 'szara';
  o.szer = Math.min(5, Math.max(1, Math.round(+c.szer) || 2));
  o.wyk = p.wykonczenia.includes(c.wyk) ? c.wyk : p.wykonczenia[0];
  if (o.uklad === 'szachownica') {
    const d = drugieDo(o);
    if (!d.length) o.uklad = 'prosty';
    else o.druga = (d.find((x) => x.id === c.druga) || d.find((x) => x.id === 'marmur-czarny') || d[0]).id;
  }
  return o;
}
export const naTekst = (c) => [c.plytka, c.format, c.uklad, c.fuga, c.szer, c.wyk, c.druga].filter(Boolean).join('.');
export function zTekstu(t) {
  const [plytka_, format, uklad, fuga, szer, wyk, druga] = String(t || '').split('.');
  return napraw({ plytka: plytka_, format, uklad, fuga, szer, wyk, druga });
}
export function opis(c) {
  const p = plytka(c.plytka);
  return `${p.nazwa}${c.druga ? ' i ' + plytka(c.druga).nazwa.toLowerCase() : ''}, ${K.formaty[c.format].nazwa}, ${K.wykonczenia[c.wyk].nazwa.toLowerCase()}, układ ${K.uklady[c.uklad].nazwa.toLowerCase()}, fuga ${K.fugi[c.fuga].nazwa.toLowerCase()} ${c.szer} mm`;
}

function los(i, j, z) {
  let h = Math.imul(i + 4096, 374761393) ^ Math.imul(j + 8192, 668265263) ^ Math.imul(z + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/* Srodki plytek w metrach: f(cx, cy, obrot, i, j). Obszar to prostokat x0..x1, y0..y1 w ukladzie wzoru. */
function siatka(uklad, a, b, x0, y0, x1, y1, f) {
  if (uklad === 'jodelka') {
    const kr = (x0 + x1) / 2, ks = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + a + b;
    const n = Math.ceil(R / b) + Math.ceil((2 * R) / a) + 4, m = Math.ceil(R / a) + 2;
    const s = Math.round((kr + ks) / (2 * b)), t = Math.round((kr - ks) / (2 * a));
    for (let j = t - m; j <= t + m; j++) for (let i = s - n; i <= s + n; i++) {
      const px = i * b + j * a, py = i * b - j * a;
      if (Math.hypot(px + a / 2 - kr, py + b / 2 - ks) < R) f(px + a / 2, py + b / 2, 0, i, 2 * j);
      if (Math.hypot(px + b / 2 - kr, py + b + a / 2 - ks) < R) f(px + b / 2, py + b + a / 2, 1, i, 2 * j + 1);
    }
    return;
  }
  const pion = uklad === 'pionowo', w = pion ? b : a, h = pion ? a : b;
  const krok = uklad === 'cegielka2' ? 1 / 2 : uklad === 'cegielka3' ? 1 / 3 : 0;
  for (let j = Math.floor(y0 / h); j * h < y1; j++) {
    const prz = krok ? ((((j * krok) % 1) + 1) % 1) * w : 0;
    for (let i = Math.floor((x0 - prz) / w); i * w + prz < x1; i++) f(i * w + prz + w / 2, j * h + h / 2, pion ? 1 : 0, i, j);
  }
}

/* Rysuje wzor na calym plotnie. skala = px na metr, (ox, oy) = przesuniecie w metrach. */
export async function rysuj(ctx, cfg, skala, ox = 0, oy = 0) {
  const p = plytka(cfg.plytka), f = K.formaty[cfg.format], d = cfg.druga ? plytka(cfg.druga) : null;
  const [a1, a2] = await Promise.all([arkusz(p.arkusz), d ? arkusz(d.arkusz) : null]);
  const { width: cw, height: ch } = ctx.canvas, W = cw / skala, H = ch / skala, pm = a1.naturalWidth / K.arkusz_m;
  const g = cfg.szer / 1000, gpx = Math.max(g * skala, .9) / skala;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = K.fugi[cfg.fuga].kolor;
  ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (f.ksztalt === 'mozaika') {
    const ar = K.arkusz_m, k = f.a / 100;
    ctx.setTransform(skala, 0, 0, skala, -ox * skala, -oy * skala);
    for (let y = Math.floor(oy / ar) * ar; y < oy + H; y += ar) for (let x = Math.floor(ox / ar) * ar; x < ox + W; x += ar) ctx.drawImage(a1, x, y, ar, ar);
    ctx.fillStyle = K.fugi[cfg.fuga].kolor;
    const gr = Math.min(gpx, k * .3);
    for (let x = Math.floor(ox / k) * k; x <= ox + W; x += k) ctx.fillRect(x - gr / 2, oy, gr, H);
    for (let y = Math.floor(oy / k) * k; y <= oy + H; y += k) ctx.fillRect(ox, y - gr / 2, W, gr);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }

  const a = f.a / 100, b = f.b / 100;
  const kafel = (cx, cy, obr, i, j) => {
    const druga = cfg.uklad === 'szachownica' && ((i + j) & 1), im = druga ? a2 : a1, pl = druga ? d : p;
    const w = a - gpx + g, h = b - gpx + g, sw = Math.min(a * pm, im.naturalWidth), sh = f.ksztalt === 'heks' ? sw : Math.min(b * pm, im.naturalHeight);
    const sx = los(i, j, 1) * (im.naturalWidth - sw);
    const sy = pl.deski ? Math.floor(los(i, j, 2) * 8) * .2 * pm : los(i, j, 2) * (im.naturalHeight - sh);
    ctx.save();
    ctx.translate(cx, cy);
    if (obr) ctx.rotate(Math.PI / 2);
    if (f.ksztalt === 'heks') {
      const r = (b / 2 - gpx / 2) / Math.cos(Math.PI / 6);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) ctx.lineTo(r * Math.sin(k * Math.PI / 3), r * Math.cos(k * Math.PI / 3));
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(im, sx, sy, sw, sw, -a / 2, -a / 2, a, a);
    } else {
      if (los(i, j, 3) > .5) ctx.rotate(Math.PI);
      ctx.drawImage(im, sx, sy, sw, sh, -w / 2, -h / 2, w, h);
    }
    const t = los(i, j, 4) - .5, moc = pl.szkliwo ? .1 : .07;
    ctx.fillStyle = t > 0 ? `rgba(255,255,255,${t * moc})` : `rgba(0,0,0,${-t * moc})`;
    ctx.fillRect(-a / 2, -a / 2, a, a);
    if (pl.szkliwo && skala > 160) {
      const e = .004;
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(-w / 2, -h / 2, w, e);
      ctx.fillStyle = 'rgba(0,0,0,.13)'; ctx.fillRect(-w / 2, h / 2 - e, w, e);
    }
    ctx.restore();
  };

  if (cfg.uklad === 'karo' || cfg.uklad === 'jodelka') {
    const R = Math.hypot(W, H) / 2, mx = ox + W / 2, my = oy + H / 2, c = Math.SQRT1_2;
    const ux = c * mx + c * my, uy = -c * mx + c * my;   // srodek plotna w ukladzie obroconym o 45 stopni
    ctx.setTransform(skala * c, skala * c, -skala * c, skala * c, -ox * skala, -oy * skala);
    siatka(cfg.uklad === 'karo' ? 'prosty' : 'jodelka', a + g, b + g, ux - R, uy - R, ux + R, uy + R, kafel);
  } else if (f.ksztalt === 'heks') {
    ctx.setTransform(skala, 0, 0, skala, -ox * skala, -oy * skala);
    const w = b + g, h = w * Math.sqrt(3) / 2;
    for (let j = Math.floor(oy / h) - 1; (j - 1) * h < oy + H; j++) for (let i = Math.floor(ox / w) - 1; (i - 1) * w < ox + W; i++) kafel((i + (j & 1 ? .5 : 0)) * w, j * h, 0, i, j);
  } else {
    ctx.setTransform(skala, 0, 0, skala, -ox * skala, -oy * skala);
    siatka(cfg.uklad, a + g, b + g, ox, oy, ox + W, oy + H, kafel);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

export async function plotno(cfg, wM, hM, skala, ox = 0, oy = 0) {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(wM * skala));
  c.height = Math.max(2, Math.round(hM * skala));
  await rysuj(c.getContext('2d', { willReadFrequently: false }), cfg, skala, ox, oy);
  return c;
}
