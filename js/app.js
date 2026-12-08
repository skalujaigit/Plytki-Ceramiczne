import { wczytajKatalog } from './wzory.js?v=89a7bbf3';
import { zdarzenie } from './ustawienia.js?v=89a7bbf3';
import { $, dymek } from './wspolne.js?v=89a7bbf3';

async function init() {
  let ruszyl = false;
  for (const z of ['wheel', 'touchstart', 'keydown']) addEventListener(z, () => { ruszyl = true; }, { once: true, passive: true });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tel]')) zdarzenie('tel_click'); });
  // dolny pasek chowa sie przy formularzu, zeby nie zaslanial pol
  new IntersectionObserver((x) => $('pasek').classList.toggle('schowaj', x[0].isIntersecting), { rootMargin: '-35% 0px 0px' }).observe($('zapytaj'));
  const raz = (id, f, m) => { const o = new IntersectionObserver((x) => { if (x.some((i) => i.isIntersecting)) { o.disconnect(); f(); } }, { rootMargin: m }); o.observe($(id)); };
  raz('zapytaj', () => import('./zapytanie.js?v=89a7bbf3').then((m) => m.start()), '900px');
  try { await wczytajKatalog(); } catch { dymek('Nie udało się wczytać płytek. Odśwież stronę.'); return; }
  raz('u-ciebie', () => zdarzenie('generator_open'), '-20% 0px');
  raz('u-ciebie', () => import('./wizualizacja.js?v=89a7bbf3').then((m) => {
    m.start();
    // wejscie z generatora wnetrz prosto do formularza: panel powyzej wlasnie urosl, wiec przewijamy jeszcze raz
    if (location.hash === '#zapytaj' && !ruszyl) $('zapytaj').scrollIntoView({ behavior: 'instant' });
  }), '900px');
}
init();
