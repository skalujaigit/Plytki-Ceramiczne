/* Płytki na zdjęciu klienta albo na przykładowej łazience. Obraz robi model AI przez Workera (logika z dema). */
import { K, PLASZCZYZNY, naTekst, opis, plytka, plotno } from './wzory.js';
import { zapisz } from './stan.js';
import { USTAWIENIA, zdarzenie } from '../dane/ustawienia';
import { $, pobierz, plytkiStylu, zmniejsz, czekanie, zapytajWorker, rozszerzenie, mini, oglos, przewin, KOMUNIKATY } from './wspolne.js';

const NAZWY = { podloga: 'Podłoga', sciany: 'Ściany', akcent: 'Ściana akcentowa' };
const ZAKRES = { plytki: PLASZCZYZNY, podloga: ['podloga'], sciany: ['sciany', 'akcent'], calosc: PLASZCZYZNY };
const AI = !!USTAWIENIA.AI_URL, PLIK_MAX = 25e6;
const korzen = $('generator'), f = $('aiForm');
let foto = null, trwa = false, wynikBlob = null, poUrl = null, token = '', tsId = null;

const blad = (t) => { $('aiBlad').textContent = t || ''; $('aiBlad').hidden = !t; };
const wybrany = (n) => f.elements[n].value;

/* Wybrany przykład z radia albo własne zdjęcie (wtedy żaden przykład nie jest zaznaczony). */
function przyklad() {
  const r = f.querySelector('input[name="przyklad"]:checked');
  return r && { id: r.value, src: r.dataset.src, w: +r.dataset.w, h: +r.dataset.h };
}

function ustawFoto(nowe) {
  foto = nowe; blad(''); wyczysc();
  const i = $('przed'), p = foto ? null : przyklad();
  if (foto) { i.src = foto.data; i.width = foto.w; i.height = foto.h; i.alt = 'Twoje zdjęcie łazienki przed zmianą płytek'; }
  else { i.src = p.src; i.width = p.w; i.height = p.h; i.alt = 'Przykładowa łazienka przed zmianą płytek'; }
  if (foto) for (const r of f.elements.przyklad) r.checked = false;
  $('wlasneInfo').hidden = !foto;
  $('zgodaZdjecie').hidden = !foto;
}

function wyczysc() {
  for (const id of ['po', 'znPrzed', 'znPo', 'granica', 'poWyniku']) $(id).hidden = true;
  $('porownanie').classList.remove('jest');
}

/* Napis widać tylko wtedy, gdy cały leży na swojej części zdjęcia: linia, która po nim przejedzie, go chowa. */
function granica() {
  const b = $('porownanie'), v = $('granica').value, x = (b.clientWidth * v) / 100, l = $('znPrzed'), p = $('znPo');
  b.style.setProperty('--x', v + '%');
  $('granica').setAttribute('aria-valuetext', `${v}% zdjęcia przed zmianą`);
  l.style.visibility = x >= l.offsetLeft + l.offsetWidth ? '' : 'hidden';
  p.style.visibility = x <= p.offsetLeft ? '' : 'hidden';
}

function turnstile() {
  window.tsGotowe = () => {
    tsId = window.turnstile.render('#turnstile', { sitekey: USTAWIENIA.TURNSTILE_SITEKEY, theme: 'dark', language: 'pl', action: 'wizualizacja', callback: (t) => { token = t; }, 'expired-callback': () => { token = ''; } });
  };
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=tsGotowe&render=explicit', async: true }));
}

async function daneFoto() {
  if (foto) return foto.data;
  const i = $('przed'); await i.decode();
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0);
  return c.toDataURL('image/jpeg', 0.88);
}

async function zapytajModel(styl, zakres, pl, czesci, sygnal) {
  const probki = {};
  for (const k of czesci) probki[k] = (await plotno(pl[k], 1.6, 1.6, 320)).toDataURL('image/jpeg', 0.8);
  return zapytajWorker('/wizualizacja', { zdjecie: await daneFoto(), plytki: Object.fromEntries(czesci.map((k) => [k, naTekst(pl[k])])), probki, styl, zakres, zgoda: true, turnstile: token || undefined }, sygnal);
}

async function generuj() {
  if (trwa) return;
  blad('');
  if (!AI) return blad('Generator jest chwilowo wyłączony. Zadzwoń do salonu, chętnie doradzimy.');
  if (foto && !$('zgodaZ').checked) { $('zgodaZ').focus(); return blad('Zaznacz zgodę na wysłanie zdjęcia.'); }
  if (USTAWIENIA.TURNSTILE_SITEKEY && !token) return blad('Poczekaj chwilę na sprawdzenie przeglądarki i kliknij ponownie.');
  const styl = wybrany('styl'), zakres = wybrany('zakres'), s = K.style.find((x) => x.id === styl), pl = plytkiStylu(s), czesci = ZAKRES[zakres];
  trwa = true; $('generuj').disabled = true; $('plik').disabled = true; wyczysc();
  zdarzenie('ai_generate', { zdjecie: foto ? 'wlasne' : przyklad().id, styl, zakres, tryb: 'zdjecie' });
  const stop = czekanie(korzen, foto ? 'Układamy płytki na Twoim zdjęciu' : 'Układamy płytki na zdjęciu');
  if (innerWidth < 1000) przewin($('porownanie'), 'center');
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 90000);
  try {
    await pokazWynik(await zapytajModel(styl, zakres, pl, czesci, ab.signal), s, zakres, pl, czesci);
  } catch (e) {
    const tekst = KOMUNIKATY[e.kod] || 'Nie udało się przygotować wizualizacji. Spróbuj ponownie.';
    blad(tekst); oglos(korzen, tekst);
  } finally {
    clearTimeout(t); stop(); trwa = false; $('generuj').disabled = false; $('plik').disabled = false;
    if (tsId !== null) { token = ''; window.turnstile.reset(tsId); }
  }
}

async function pokazWynik(blob, s, zakres, pl, czesci) {
  const u = URL.createObjectURL(blob), po = $('po');
  po.src = u;
  try { await po.decode(); } catch { URL.revokeObjectURL(u); throw new Error('obraz'); }
  if (poUrl) URL.revokeObjectURL(poUrl);
  poUrl = u; wynikBlob = blob;
  for (const id of ['po', 'znPrzed', 'znPo', 'granica', 'poWyniku']) $(id).hidden = false;
  $('granica').value = 30; $('porownanie').classList.add('jest'); granica();
  const nazwy = [...new Set(czesci.map((k) => plytka(pl[k].plytka).nazwa))].join(', ');
  $('wynikTyt').textContent = `${s.nazwa}.`;
  $('wynikOpis').textContent = nazwy + '.';
  $('generuj').textContent = 'Wygeneruj ponownie';
  const ile = blob.zostalo;
  $('limitInfo').hidden = !(Number.isFinite(ile) && ile <= 5);
  $('limitInfo').textContent = ile > 0 ? `Dziś możesz zrobić jeszcze ${ile} ${ile === 1 ? 'wizualizację' : ile < 5 ? 'wizualizacje' : 'wizualizacji'}.` : 'To była ostatnia wizualizacja na dziś.';
  oglos(korzen, `Wizualizacja gotowa: ${s.nazwa}. Przesuń suwak, żeby porównać zdjęcie przed i po.`);
  zapisz('wiz', {
    tytul: 'Wizualizacja z Twojego zdjęcia',
    mini: mini(po),
    wiersze: [['Styl', s.nazwa], ['Co zmienić', f.querySelector(`input[name="zakres"][value="${zakres}"]`).closest('label').textContent.trim()], ...czesci.map((k) => [NAZWY[k], opis(pl[k])]), ['Zdjęcie', foto ? 'własne' : 'przykładowa łazienka']],
  });
}

f.addEventListener('change', (e) => { if (e.target.name === 'przyklad' && !trwa) ustawFoto(null); });
$('plik').addEventListener('change', async (e) => {
  const p = e.target.files[0]; e.target.value = '';
  if (!p || trwa) return;
  blad('');
  if (p.size > PLIK_MAX) return blad('To zdjęcie jest za duże. Wybierz plik do 25 MB.');
  try { ustawFoto(await zmniejsz(p)); oglos(korzen, 'Zdjęcie dodane. Wybierz styl i kliknij przycisk pod formularzem.'); }
  catch { blad('Nie udało się otworzyć tego pliku. Wybierz zdjęcie JPG, PNG albo WebP.'); }
});
$('granica').addEventListener('input', granica);
addEventListener('resize', () => { if (!$('granica').hidden) granica(); });
f.addEventListener('submit', (e) => { e.preventDefault(); generuj(); });
$('pobierzWiz').addEventListener('click', () => wynikBlob && pobierz(wynikBlob, 'wizualizacja-lazienki.' + rozszerzenie(wynikBlob)));
if (AI && USTAWIENIA.TURNSTILE_SITEKEY) turnstile();
if (!AI) blad('Generator jest chwilowo wyłączony. Zadzwoń do salonu, chętnie doradzimy.');
const o = new IntersectionObserver((x) => { if (x.some((i) => i.isIntersecting)) { o.disconnect(); zdarzenie('generator_open', { tryb: 'zdjecie' }); } }, { rootMargin: '-20% 0px' });
o.observe(korzen);
