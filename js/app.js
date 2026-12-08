import { wczytajKatalog, K, PLASZCZYZNY, zTekstu } from './wzory.js';
import { zdarzenie } from './ustawienia.js';

const $ = (id) => document.getElementById(id);

let dymekT;
export function dymek(t) { const d = $('dymek'); d.textContent = t; d.classList.add('widac'); clearTimeout(dymekT); dymekT = setTimeout(() => d.classList.remove('widac'), 2600); }
export function pobierz(blob, nazwa) { const u = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: u, download: nazwa }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

/* Hero: plytki ukladane na zdjeciu z galerii salonu. */
function hero() {
  const box = $('heroStyle'), ctx = $('heroPlotno').getContext('2d');
  let nr = 0, ruszone = false;
  const style = [{ id: 'oryginal', nazwa: 'Oryginał' }, ...K.style];
  async function poloz(s) {
    const n = ++nr;
    for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.id === s.id));
    const { komponuj, uloz, wczytajZdjecie } = await import('./zdjecie.js');
    const c = s.id === 'oryginal' ? (await wczytajZdjecie('wanna')).foto : await komponuj('wanna', Object.fromEntries(PLASZCZYZNY.map((k) => [k, zTekstu(s[k])])));
    if (n === nr) await uloz(ctx, c);
  }
  box.append(...style.map((s) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: s.nazwa });
    b.dataset.id = s.id; b.setAttribute('aria-pressed', String(s.id === 'oryginal'));
    b.addEventListener('click', () => { ruszone = true; poloz(s).catch(() => dymek('Nie udało się wczytać wzoru. Spróbuj jeszcze raz.')); });
    return b;
  }));
  // raz, po zaladowaniu strony, pokazujemy na czym polega narzedzie
  const pokaz = () => setTimeout(() => { if (!ruszone && scrollY < innerHeight * .6 && !document.hidden) poloz(K.style.find((s) => s.id === 'glamour')).catch(() => {}); }, 1800);
  document.readyState === 'complete' ? pokaz() : addEventListener('load', pokaz, { once: true });
}

async function init() {
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tel]')) zdarzenie('tel_click'); });
  // dolny pasek chowa sie przy formularzu, zeby nie zaslanial pol
  new IntersectionObserver((x) => $('pasek').classList.toggle('schowaj', x[0].isIntersecting), { rootMargin: '-35% 0px 0px' }).observe($('zapytaj'));
  const raz = (id, f, m) => { const o = new IntersectionObserver((x) => { if (x.some((i) => i.isIntersecting)) { o.disconnect(); f(); } }, { rootMargin: m }); o.observe($(id)); };
  raz('zapytaj', () => import('./zapytanie.js').then((m) => m.start()), '900px');
  try { await wczytajKatalog(); } catch { dymek('Nie udało się wczytać płytek. Odśwież stronę.'); return; }
  hero();
  raz('u-ciebie', () => zdarzenie('generator_open'), '-20% 0px');
  raz('u-ciebie', () => import('./wizualizacja.js').then((m) => m.start()), '900px');
}
init();
