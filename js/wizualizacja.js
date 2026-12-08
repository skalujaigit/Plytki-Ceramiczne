/* Wizualizacja na zdjeciu. Z adresem Workera w ustawieniach: model AI. Bez niego albo przy awarii: tryb pokazowy na gotowych lazienkach. */
import { K, PLASZCZYZNY, zTekstu, naTekst, plytka, plotno } from './wzory.js';
import { stan, sledz, zmienWiz } from './stan.js';
import { komponuj } from './zdjecie.js';
import { USTAWIENIA, zdarzenie } from './ustawienia.js';
import { pobierz } from './app.js';

const $ = (id) => document.getElementById(id);
const PRZYKLADY = [['umywalka', 'Z umywalką'], ['wanna', 'Z wanną'], ['wc', 'Z prysznicem']];
const ZAKRES = [['plytki', 'Same płytki', PLASZCZYZNY], ['podloga', 'Tylko podłoga', ['podloga']], ['sciany', 'Tylko ściany', ['sciany', 'akcent']], ['calosc', 'Płytki, meble i armatura', PLASZCZYZNY]];
const AI = !!USTAWIENIA.AI_URL, BOK = 1536, PLIK_MAX = 25e6;
let foto = { id: 'umywalka' }, styl = 'moje', zakres = 'plytki', trwa = false, wynikBlob = null, poUrl = null, token = '', tsId = null;

const przycisk = (tresc, id) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.append(...tresc); return b; };
const obrazek = (src, w = 176, h = 176) => Object.assign(new Image(w, h), { src, alt: '', loading: 'lazy' });
const zaznacz = (box, id) => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.id === id)); };
const blad = (t) => { $('aiBlad').textContent = t || ''; $('aiBlad').hidden = !t; };
const wybranePlytki = () => { const s = K.style.find((x) => x.id === styl); return Object.fromEntries(PLASZCZYZNY.map((k) => [k, s ? zTekstu(s[k]) : stan.plytki[k]])); };

function probki(b, p) { b.firstChild.replaceChildren(...PLASZCZYZNY.map((k) => obrazek(`assets/plytki/mini/${p[k].plytka}.webp`))); }

export function start() {
  $('przyklady').append(...PRZYKLADY.map(([id, n]) => przycisk([obrazek(`assets/przyklady/${id}-s.webp`, 320, 240), n], id)));
  $('przyklady').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !trwa) ustawFoto({ id: b.dataset.id }); });
  const st = $('style');
  st.append(...[{ id: 'moje', nazwa: 'Moje płytki z konfiguratora' }, ...K.style].map((s) => przycisk([document.createElement('span'), s.nazwa], s.id)));
  const odswiez = () => { for (const b of st.children) { const s = K.style.find((x) => x.id === b.dataset.id); probki(b, s ? Object.fromEntries(PLASZCZYZNY.map((k) => [k, zTekstu(s[k])])) : stan.plytki); } };
  odswiez();
  sledz((co) => { if (PLASZCZYZNY.includes(co)) probki(st.firstChild, stan.plytki); });
  st.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { styl = b.dataset.id; zaznacz(st, styl); } });
  $('doWizualizacji').addEventListener('click', () => { styl = 'moje'; zaznacz(st, styl); });
  $('zakres').append(...ZAKRES.filter((z) => AI || z[0] !== 'calosc').map(([id, n]) => przycisk([n], id)));
  $('zakres').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { zakres = b.dataset.id; zaznacz($('zakres'), zakres); } });
  zaznacz(st, styl); zaznacz($('zakres'), zakres); zaznacz($('przyklady'), foto.id);
  $('kafle').append(...Array.from({ length: 40 }, () => document.createElement('i')));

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
  $('pobierzWiz').addEventListener('click', () => wynikBlob && pobierz(wynikBlob, 'wizualizacja-lazienki.' + (wynikBlob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')));
  if (AI && USTAWIENIA.TURNSTILE_SITEKEY) turnstile();
}

function turnstile() {
  window.tsGotowe = () => { tsId = window.turnstile.render('#turnstile', { sitekey: USTAWIENIA.TURNSTILE_SITEKEY, theme: 'dark', language: 'pl', action: 'wizualizacja', callback: (t) => { token = t; }, 'expired-callback': () => { token = ''; } }); };
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=tsGotowe&render=explicit', async: true }));
}

/* Zdjecie zmniejszamy w telefonie: szybsza wysylka, a przy okazji znikaja dane EXIF z lokalizacja. */
async function zmniejsz(plik) {
  const b = await createImageBitmap(plik, { imageOrientation: 'from-image' }), s = Math.min(1, BOK / Math.max(b.width, b.height));
  const c = document.createElement('canvas'); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); b.close();
  return { wlasne: true, data: c.toDataURL('image/jpeg', .86), w: c.width, h: c.height };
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
  const r = await fetch(USTAWIENIA.AI_URL.replace(/\/$/, '') + '/wizualizacja', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: sygnal,
    body: JSON.stringify({ zdjecie: await daneFoto(), plytki: Object.fromEntries(czesci.map((k) => [k, naTekst(pl[k])])), probki: probki_, styl: styl === 'moje' ? null : styl, zakres, zgoda: true, turnstile: token || undefined }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.obraz) throw Object.assign(new Error(j.blad || 'http_' + r.status), { kod: j.blad });
  return (await fetch(j.obraz)).blob();
}

/* Okno oczekiwania: kafle ukladaja sie na zdjeciu w tempie odliczania. */
function czekanie(model) {
  const k = [...$('kafle').children], t0 = Date.now(), PLAN = 15;
  $('czekaj').hidden = false;
  $('czekajModel').textContent = model ? 'Model generacyjny w wersji demo' : '';
  $('czekajOpis').textContent = model ? 'Układamy płytki na Twoim zdjęciu' : 'Układamy płytki na zdjęciu';
  const krok = () => {
    const s = (Date.now() - t0) / 1000, ile = model ? (1 - Math.exp(-s / 7)) * 40 : 40;
    k.forEach((x, i) => x.classList.toggle('jest', ((i * 17) % 40) < ile));
    $('czekajCzas').textContent = !model ? '' : s < PLAN ? `Około ${Math.ceil(PLAN - s)} s` : 'Jeszcze chwila';
  };
  krok();
  const t = setInterval(krok, 250);
  return () => { clearInterval(t); $('czekaj').hidden = true; k.forEach((x) => x.classList.remove('jest')); };
}

const KOMUNIKATY = {
  limit: 'Dzisiejszy limit wizualizacji się wyczerpał. Wróć jutro albo wyślij zestawienie do salonu.',
  limit_minuta: 'Za szybko. Odczekaj minutę i spróbuj ponownie.',
  bot: 'Nie udało się potwierdzić, że nie jesteś robotem. Odśwież stronę i spróbuj ponownie.',
  zdjecie: 'Tego zdjęcia nie da się użyć. Wybierz inne, najlepiej JPG zrobione w jasnym świetle.',
  odmowa: 'Model nie rozpoznał łazienki na tym zdjęciu. Zrób zdjęcie całego pomieszczenia, bez osób.',
};

async function generuj() {
  if (trwa) return;
  blad('');
  if (foto.wlasne && !AI) return blad('Wizualizacja na własnym zdjęciu jest jeszcze wyłączona w tej wersji demo. Wybierz jedną z przykładowych łazienek powyżej.');
  if (foto.wlasne && !$('zgodaZ').checked) { $('zgodaZ').focus(); return blad('Zaznacz zgodę na wysłanie zdjęcia.'); }
  if (AI && USTAWIENIA.TURNSTILE_SITEKEY && !token) return blad('Poczekaj chwilę na sprawdzenie przeglądarki i kliknij ponownie.');
  trwa = true; $('generuj').disabled = true; $('plik').disabled = true; wyczysc();
  zdarzenie('ai_generate', { zdjecie: foto.wlasne ? 'wlasne' : foto.id, styl, zakres, tryb: AI ? 'ai' : 'pokaz' });
  const pl = wybranePlytki(), czesci = ZAKRES.find((z) => z[0] === zakres)[2], stop = czekanie(AI);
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
    await pokazWynik(blob, pl, czesci, pokaz);
  } catch (e) {
    blad(KOMUNIKATY[e.kod] || 'Nie udało się przygotować wizualizacji. Spróbuj ponownie albo wybierz przykładową łazienkę.');
  } finally {
    clearTimeout(t); stop(); trwa = false; $('generuj').disabled = false; $('plik').disabled = false;
    if (tsId !== null) { token = ''; window.turnstile.reset(tsId); }
  }
}

async function pokazWynik(blob, pl, czesci, pokaz) {
  const u = URL.createObjectURL(blob), po = $('po');
  po.src = u;
  try { await po.decode(); } catch { URL.revokeObjectURL(u); throw new Error('obraz'); }
  if (poUrl) URL.revokeObjectURL(poUrl);
  poUrl = u; wynikBlob = blob;
  for (const id of ['po', 'znPrzed', 'znPo', 'granica', 'poWyniku']) $(id).hidden = false;
  $('granica').value = 30; $('porownanie').classList.add('jest'); granica();
  const s = K.style.find((x) => x.id === styl), nazwy = [...new Set(czesci.map((k) => plytka(pl[k].plytka).nazwa))].join(', ');
  $('wynikTyt').textContent = s ? `${s.nazwa}.` : 'Twoje płytki.';
  $('wynikOpis').textContent = nazwy + (pokaz ? '. Tryb pokazowy: wzór nałożony na gotową wizualizację z galerii salonu.' : '.');
  $('generuj').textContent = 'Wygeneruj ponownie';
  const k = Math.min(1, 640 / po.naturalWidth), c = document.createElement('canvas'); c.width = Math.round(po.naturalWidth * k); c.height = Math.round(po.naturalHeight * k);
  c.getContext('2d').drawImage(po, 0, 0, c.width, c.height);
  zmienWiz({ mini: c.toDataURL('image/jpeg', .75), opis: `${s ? 'Styl ' + s.nazwa : 'Płytki z konfiguratora'} (${nazwy}), ${foto.wlasne ? 'zdjęcie klienta' : 'przykładowa łazienka'}` });
}
