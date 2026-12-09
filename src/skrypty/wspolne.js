/* Wspólne drobiazgi generatora ze zdjęć (wizualizacja.js) i generatora wnętrz (wnetrza.js). */
import { PLASZCZYZNY, zTekstu } from './wzory.js';
import { USTAWIENIA } from '../dane/ustawienia';

export const $ = (id) => document.getElementById(id);
export const plytkiStylu = (s) => Object.fromEntries(PLASZCZYZNY.map((k) => [k, zTekstu(s[k])]));
export const rozszerzenie = (b) => (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
export const ruchOgraniczony = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const przewin = (el, block = 'start') => el.scrollIntoView({ block, behavior: ruchOgraniczony() ? 'auto' : 'smooth' });

export function pobierz(blob, nazwa) {
  const u = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: u, download: nazwa });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}

/* Zdjęcie zmniejszamy w przeglądarce: szybsza wysyłka, a przy okazji znikają dane EXIF z lokalizacją. */
export async function zmniejsz(plik, BOK = 1536) {
  const b = await createImageBitmap(plik, { imageOrientation: 'from-image' }), s = Math.min(1, BOK / Math.max(b.width, b.height));
  const c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  return { wlasne: true, data: c.toDataURL('image/jpeg', 0.86), w: c.width, h: c.height };
}

/* Mała kopia obrazu do formularza (sessionStorage ma ok. 5 MB, a mail nie potrzebuje pełnej jakości). */
export function mini(img, bok = 640) {
  const k = Math.min(1, bok / img.naturalWidth), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

export const oglos = (korzen, tekst) => { korzen.querySelector('[data-ogloszenie]').textContent = tekst; };

/* Okno oczekiwania: kafle układają się na obrazie w tempie odliczania. Komunikat w aria-live, licznik tylko wizualnie. */
export function czekanie(korzen, opis, PLAN = 15) {
  const kafle = korzen.querySelector('[data-kafle]'), okno = korzen.querySelector('[data-czekaj]');
  if (!kafle.children.length) kafle.append(...Array.from({ length: 40 }, () => document.createElement('i')));
  const k = [...kafle.children], t0 = Date.now();
  okno.hidden = false;
  okno.querySelector('[data-opis]').textContent = `${opis}. Zwykle trwa to kilkanaście sekund, nie zamykaj strony.`;
  oglos(korzen, okno.querySelector('[data-opis]').textContent);
  const czas = okno.querySelector('[data-czas]');
  const krok = () => {
    const s = (Date.now() - t0) / 1000, ile = (1 - Math.exp((-s / PLAN) * 2)) * 40;
    k.forEach((x, i) => x.classList.toggle('jest', (i * 17) % 40 < ile));
    czas.textContent = s < PLAN ? `Około ${Math.ceil(PLAN - s)} s` : s < PLAN * 3 ? 'Jeszcze chwila' : 'Trwa dłużej niż zwykle';
  };
  krok();
  const t = setInterval(krok, 250);
  return () => { clearInterval(t); okno.hidden = true; k.forEach((x) => x.classList.remove('jest')); };
}

export const KOMUNIKATY = {
  limit: 'Dzisiejszy limit wizualizacji się wyczerpał. Wróć jutro albo zadzwoń do salonu.',
  limit_minuta: 'Za szybko. Odczekaj minutę i spróbuj ponownie.',
  bot: 'Nie udało się potwierdzić, że nie jesteś robotem. Odśwież stronę i spróbuj ponownie.',
  zdjecie: 'Tego zdjęcia nie da się użyć, bo jest za duże albo uszkodzone. Wybierz inne, najlepiej JPG zrobione w jasnym świetle.',
  odmowa: 'Model nie rozpoznał łazienki na tym zdjęciu. Zrób zdjęcie całego pomieszczenia, bez osób.',
  siec: 'Brak połączenia z internetem. Sprawdź zasięg albo Wi-Fi i spróbuj ponownie.',
  czas: 'Model odpowiada dziś wolniej niż zwykle. Spróbuj ponownie za chwilę.',
};

/* Zapytanie do Workera AI. Zwraca obraz jako Blob, przy błędzie rzuca Error z polem kod. */
export async function zapytajWorker(trasa, dane, sygnal) {
  let r;
  try {
    r = await fetch(USTAWIENIA.AI_URL.replace(/\/$/, '') + trasa, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: sygnal, body: JSON.stringify(dane) });
  } catch (e) {
    throw Object.assign(new Error('siec'), { kod: sygnal?.aborted ? 'czas' : 'siec' });
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.obraz) throw Object.assign(new Error(j.blad || 'http_' + r.status), { kod: j.blad || (r.status === 413 ? 'zdjecie' : undefined) });
  const b = await (await fetch(j.obraz)).blob();
  Object.assign(b, { zostalo: j.zostalo });
  if (j.spis) Object.assign(b, { spis: j.spis, podpis: j.podpis }); // spis przedmiotów z pierwszego kadru dla następnych
  return b;
}
