/* Wspolne drobiazgi generatora ze zdjec (wizualizacja.js) i generatora wnetrz (wnetrza.js). */
import { PLASZCZYZNY, zTekstu } from './wzory.js?v=089f9448';
import { USTAWIENIA } from './ustawienia.js?v=089f9448';

export const $ = (id) => document.getElementById(id);
let dymekT;
export function dymek(t) { const d = $('dymek'); d.textContent = t; d.classList.add('widac'); clearTimeout(dymekT); dymekT = setTimeout(() => d.classList.remove('widac'), 2600); }
export function pobierz(blob, nazwa) { const u = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: u, download: nazwa }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

export const przycisk = (tresc, id) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.append(...tresc); return b; };
export const obrazek = (src, w = 176, h = 176) => Object.assign(new Image(w, h), { src, alt: '', loading: 'lazy' });
export const zaznacz = (box, id) => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.id === id)); };
export const plytkiStylu = (s) => Object.fromEntries(PLASZCZYZNY.map((k) => [k, zTekstu(s[k])]));
export function probki(s) { const e = document.createElement('span'), p = plytkiStylu(s); e.append(...PLASZCZYZNY.map((k) => obrazek(`assets/plytki/mini/${p[k].plytka}.webp`))); return e; }

/* Zdjecie zmniejszamy w telefonie: szybsza wysylka, a przy okazji znikaja dane EXIF z lokalizacja. */
export async function zmniejsz(plik, BOK = 1536) {
  const b = await createImageBitmap(plik, { imageOrientation: 'from-image' }), s = Math.min(1, BOK / Math.max(b.width, b.height));
  const c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  return { wlasne: true, data: c.toDataURL('image/jpeg', .86), w: c.width, h: c.height };
}

/* Okno oczekiwania: kafle ukladaja sie na zdjeciu w tempie odliczania. */
export function czekanie(opisCzekania, PLAN = 15) {
  if (!$('kafle').children.length) $('kafle').append(...Array.from({ length: 40 }, () => document.createElement('i')));
  const k = [...$('kafle').children], t0 = Date.now();
  $('czekaj').hidden = false;
  $('czekajModel').textContent = 'Model generacyjny w wersji demo';
  $('czekajOpis').textContent = opisCzekania;
  const krok = () => {
    const s = (Date.now() - t0) / 1000, ile = (1 - Math.exp(-s / PLAN * 2)) * 40;
    k.forEach((x, i) => x.classList.toggle('jest', ((i * 17) % 40) < ile));
    $('czekajCzas').textContent = s < PLAN ? `Około ${Math.ceil(PLAN - s)} s` : 'Jeszcze chwila';
  };
  krok();
  const t = setInterval(krok, 250);
  return () => { clearInterval(t); $('czekaj').hidden = true; k.forEach((x) => x.classList.remove('jest')); };
}

export const KOMUNIKATY = {
  limit: 'Dzisiejszy limit wizualizacji się wyczerpał. Wróć jutro albo napisz do salonu.',
  limit_minuta: 'Za szybko. Odczekaj minutę i spróbuj ponownie.',
  bot: 'Nie udało się potwierdzić, że nie jesteś robotem. Odśwież stronę i spróbuj ponownie.',
  zdjecie: 'Tego zdjęcia nie da się użyć. Wybierz inne, najlepiej JPG zrobione w jasnym świetle.',
  odmowa: 'Model nie rozpoznał łazienki na tym zdjęciu. Zrób zdjęcie całego pomieszczenia, bez osób.',
};

/* Zapytanie do Workera. Zwraca obraz jako Blob, przy bledzie rzuca Error z polem kod. */
export async function zapytajWorker(trasa, dane, sygnal) {
  const r = await fetch(USTAWIENIA.AI_URL.replace(/\/$/, '') + trasa, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: sygnal, body: JSON.stringify(dane) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.obraz) throw Object.assign(new Error(j.blad || 'http_' + r.status), { kod: j.blad });
  const b = await (await fetch(j.obraz)).blob();
  if (j.spis) Object.assign(b, { spis: j.spis, podpis: j.podpis });   // spis przedmiotow z pierwszego kadru dla nastepnych
  return b;
}
export const rozszerzenie = (b) => (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
