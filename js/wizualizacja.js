/* Wizualizacja na zdjeciu. Z adresem Workera w ustawieniach: model AI. Bez niego albo przy awarii: tryb pokazowy na gotowych lazienkach. */
import { K, PLASZCZYZNY, naTekst, opis, plytka, plotno } from './wzory.js';
import { zmienWiz } from './stan.js';
import { komponuj } from './zdjecie.js';
import { USTAWIENIA, zdarzenie } from './ustawienia.js';
import { $, pobierz, przycisk, obrazek, zaznacz, probki, plytkiStylu, zmniejsz, czekanie, zapytajWorker, rozszerzenie, KOMUNIKATY } from './wspolne.js';

const PRZYKLADY = [['umywalka', 'Z umywalką'], ['wanna', 'Z wanną'], ['wc', 'Z prysznicem']];
const NAZWY = { podloga: 'Podłoga', sciany: 'Ściany', akcent: 'Ściana akcentowa' };
const ZAKRES = [['plytki', 'Same płytki', PLASZCZYZNY], ['podloga', 'Tylko podłoga', ['podloga']], ['sciany', 'Tylko ściany', ['sciany', 'akcent']], ['calosc', 'Płytki, meble i armatura', PLASZCZYZNY]];
const AI = !!USTAWIENIA.AI_URL, PLIK_MAX = 25e6;
let foto = { id: 'umywalka' }, styl = K.style[0].id, zakres = 'plytki', trwa = false, wynikBlob = null, poUrl = null, token = '', tsId = null;

const blad = (t) => { $('aiBlad').textContent = t || ''; $('aiBlad').hidden = !t; };
export function start() {
  $('przyklady').append(...PRZYKLADY.map(([id, n]) => przycisk([obrazek(`assets/przyklady/${id}-s.webp`, 320, 240), n], id)));
  $('przyklady').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !trwa) ustawFoto({ id: b.dataset.id }); });
  const st = $('style');
  st.append(...K.style.map((s) => przycisk([probki(s), s.nazwa], s.id)));
  st.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { styl = b.dataset.id; zaznacz(st, styl); } });
  $('zakres').append(...ZAKRES.filter((z) => AI || z[0] !== 'calosc').map(([id, n]) => przycisk([n], id)));
  $('zakres').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { zakres = b.dataset.id; zaznacz($('zakres'), zakres); } });
  zaznacz(st, styl); zaznacz($('zakres'), zakres); zaznacz($('przyklady'), foto.id);

  $('plik').addEventListener('change', async (e) => {
    const p = e.target.files[0]; e.target.value = '';
    if (!p || trwa) return;
    blad('');
    if (p.size > PLIK_MAX) return blad('To zdjęcie jest za duże. Wybierz plik do 25 MB.');
    try { ustawFoto(await zmniejsz(p)); } catch { blad('Nie udało się otworzyć tego pliku. Wybierz zdjęcie JPG, PNG albo WebP.'); }
  });
  $('granica').addEventListener('input', granica);
  addEventListener('resize', granica);
  $('aiForm').addEventListener('submit', (e) => { e.preventDefault(); generuj(); });
  $('pobierzWiz').addEventListener('click', () => wynikBlob && pobierz(wynikBlob, 'wizualizacja-lazienki.' + rozszerzenie(wynikBlob)));
  if (AI && USTAWIENIA.TURNSTILE_SITEKEY) turnstile();
}

function turnstile() {
  window.tsGotowe = () => { tsId = window.turnstile.render('#turnstile', { sitekey: USTAWIENIA.TURNSTILE_SITEKEY, theme: 'dark', language: 'pl', action: 'wizualizacja', callback: (t) => { token = t; }, 'expired-callback': () => { token = ''; } }); };
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=tsGotowe&render=explicit', async: true }));
}

/* Napis widac tylko wtedy, gdy caly lezy na swojej czesci zdjecia: linia, ktora po nim przejedzie, go chowa. */
function granica() {
  const b = $('porownanie'), v = $('granica').value, x = b.clientWidth * v / 100, l = $('znPrzed'), p = $('znPo');
  b.style.setProperty('--x', v + '%');
  l.style.visibility = x >= l.offsetLeft + l.offsetWidth ? '' : 'hidden';
  p.style.visibility = x <= p.offsetLeft ? '' : 'hidden';
}

function ustawFoto(f) {
  foto = f; blad(''); wyczysc();
  const i = $('przed');
  if (f.wlasne) { i.src = f.data; i.width = f.w; i.height = f.h; } else { i.src = `assets/przyklady/${f.id}.webp`; i.width = 1280; i.height = { umywalka: 800, wanna: 917, wc: 1050 }[f.id]; }
  zaznacz($('przyklady'), f.id);
  $('zgodaZdjecie').hidden = !f.wlasne;
}
function wyczysc() {
  for (const id of ['po', 'znPrzed', 'znPo', 'granica', 'poWyniku']) $(id).hidden = true;
  $('porownanie').classList.remove('jest');
}

async function daneFoto() {
  if (foto.wlasne) return foto.data;
  const i = $('przed'); await i.decode();
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0);
  return c.toDataURL('image/jpeg', .88);
}

async function zapytajModel(pl, czesci, sygnal) {
  const probki_ = {};
  for (const k of czesci) probki_[k] = (await plotno(pl[k], 1.6, 1.6, 320)).toDataURL('image/jpeg', .8);
  return zapytajWorker('/wizualizacja', { zdjecie: await daneFoto(), plytki: Object.fromEntries(czesci.map((k) => [k, naTekst(pl[k])])), probki: probki_, styl, zakres, zgoda: true, turnstile: token || undefined }, sygnal);
}

async function generuj() {
  if (trwa) return;
  blad('');
  if (foto.wlasne && !AI) return blad('Wizualizacja na własnym zdjęciu jest jeszcze wyłączona w tej wersji demo. Wybierz jedną z przykładowych łazienek powyżej.');
  if (foto.wlasne && !$('zgodaZ').checked) { $('zgodaZ').focus(); return blad('Zaznacz zgodę na wysłanie zdjęcia.'); }
  if (AI && USTAWIENIA.TURNSTILE_SITEKEY && !token) return blad('Poczekaj chwilę na sprawdzenie przeglądarki i kliknij ponownie.');
  trwa = true; $('generuj').disabled = true; $('plik').disabled = true; wyczysc();
  zdarzenie('ai_generate', { zdjecie: foto.wlasne ? 'wlasne' : foto.id, styl, zakres, tryb: AI ? 'ai' : 'pokaz' });
  const s = K.style.find((x) => x.id === styl), pl = plytkiStylu(s), czesci = ZAKRES.find((z) => z[0] === zakres)[2], stop = czekanie(AI, foto.wlasne ? 'Układamy płytki na Twoim zdjęciu' : 'Układamy płytki na zdjęciu');
  if (innerWidth < 1000) $('porownanie').scrollIntoView({ block: 'center' });
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 90000);
  try {
    let blob, pokaz = !AI;
    if (AI) {
      try { blob = await zapytajModel(pl, czesci, ab.signal); }
      catch (e) { if (foto.wlasne) throw e; console.warn('[wizualizacja]', e.message); pokaz = true; }
    }
    if (pokaz) {
      const [c] = await Promise.all([komponuj(foto.id, Object.fromEntries(czesci.map((k) => [k, pl[k]]))), new Promise((r) => setTimeout(r, 700))]);
      blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', .9));
    }
    await pokazWynik(blob, s, pl, czesci, pokaz);
  } catch (e) {
    blad(KOMUNIKATY[e.kod] || 'Nie udało się przygotować wizualizacji. Spróbuj ponownie albo wybierz przykładową łazienkę.');
  } finally {
    clearTimeout(t); stop(); trwa = false; $('generuj').disabled = false; $('plik').disabled = false;
    if (tsId !== null) { token = ''; window.turnstile.reset(tsId); }
  }
}

async function pokazWynik(blob, s, pl, czesci, pokaz) {
  const u = URL.createObjectURL(blob), po = $('po');
  po.src = u;
  try { await po.decode(); } catch { URL.revokeObjectURL(u); throw new Error('obraz'); }
  if (poUrl) URL.revokeObjectURL(poUrl);
  poUrl = u; wynikBlob = blob;
  for (const id of ['po', 'znPrzed', 'znPo', 'granica', 'poWyniku']) $(id).hidden = false;
  $('granica').value = 30; $('porownanie').classList.add('jest'); granica();
  const nazwy = [...new Set(czesci.map((k) => plytka(pl[k].plytka).nazwa))].join(', ');
  $('wynikTyt').textContent = `${s.nazwa}.`;
  $('wynikOpis').textContent = nazwy + (pokaz ? '. Tryb pokazowy: wzór nałożony na gotową wizualizację z galerii salonu.' : '.');
  $('generuj').textContent = 'Wygeneruj ponownie';
  const k = Math.min(1, 640 / po.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(po.naturalWidth * k); c.height = Math.round(po.naturalHeight * k);
  c.getContext('2d').drawImage(po, 0, 0, c.width, c.height);
  zmienWiz({ mini: c.toDataURL('image/jpeg', .75), wiersze: [['Styl', s.nazwa], ...czesci.map((k) => [NAZWY[k], opis(pl[k])]), ['Zdjęcie', foto.wlasne ? 'własne' : 'przykładowa łazienka']] });
}
