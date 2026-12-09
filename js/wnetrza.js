/* Generator wnetrz: jedno zdjecie od zera, potem kolejne kadry tego samego pomieszczenia i inne odslony kolorystyczne. */
import { wczytajKatalog, K, PLASZCZYZNY, naTekst, opis, plotno } from './wzory.js?v=c9080353';
import { zmienWiz } from './stan.js?v=c9080353';
import { USTAWIENIA, zdarzenie } from './ustawienia.js?v=c9080353';
import { $, pobierz, przycisk, zaznacz, probki, plytkiStylu, zmniejsz, czekanie, zapytajWorker, rozszerzenie, KOMUNIKATY } from './wspolne.js?v=c9080353';

const NAZWY = { podloga: 'Podłoga', sciany: 'Ściany', akcent: 'Akcent' };
const BLEDY = { ...KOMUNIKATY, zdjecie: 'Tego zdjęcia płytki nie da się użyć. Wybierz inne, najlepiej JPG zrobione na wprost.', odmowa: 'Nie udało się przygotować tego wnętrza. Spróbuj ponownie.' };
let S, wybor = { pomieszczenie: 'prysznic', styl: 'beton-i-drewno', widok: 'las', swiatlo: 'slonce' }, wlasne = { sciany: null, podloga: null };
let seria = null, aktywne = null, trwa = false;   // seria = { wybor, plytki, wzorzec, kadry: [{ id, nazwa, styl, blob, url }] }

const blad = (t) => { $('wnBlad').textContent = t || ''; $('wnBlad').hidden = !t; if (t) $('wnBlad').scrollIntoView({ block: 'nearest' }); };
const z = (lista, id) => lista.find((x) => x.id === id);
const probkiModelu = new Map();
async function probkiDla(idStylu) {
  if (!probkiModelu.has(idStylu)) {
    const p = plytkiStylu(z(K.style, idStylu)), o = {};
    for (const k of PLASZCZYZNY) o[k] = (await plotno(p[k], 1.6, 1.6, 400)).toDataURL('image/jpeg', .84);
    probkiModelu.set(idStylu, o);
  }
  return probkiModelu.get(idStylu);
}

async function kadr(ujecie, w, pl, wzorzec, spis) {
  const dane = { pomieszczenie: w.pomieszczenie, widok: w.widok, swiatlo: w.swiatlo, ujecie, wzorzec, ...spis };
  if (pl.wlasne) { dane.wlasne = pl.wlasne; dane.zgoda = true; } else { dane.styl = pl.styl; dane.probki = await probkiDla(pl.styl); }
  return zapytajWorker('/studio', dane, AbortSignal.timeout(130000));
}

function pokaz(k) {
  aktywne = k;
  $('scena').removeAttribute('srcset'); $('scena').src = k.url; $('scena').alt = `${z(S.pomieszczenia, seria.wybor.pomieszczenie).nazwa}, ${k.nazwa.toLowerCase()}`;
  $('przykladZnak').hidden = true;
  rysujPasek();
}
function rysujPasek() {
  $('kadry').replaceChildren(...seria.kadry.map((k) => {
    const b = przycisk(k.url ? [Object.assign(new Image(), { src: k.url, alt: '' }), k.nazwa] : [Object.assign(document.createElement('span'), { className: 'pusty', textContent: k.padl ? 'Nie wyszło' : 'Robimy zdjęcie' }), k.nazwa], k.id);
    b.disabled = !k.url; b.setAttribute('aria-pressed', String(k === aktywne));
    b.addEventListener('click', () => pokaz(k));
    return b;
  }));
}
function zajete(t) { trwa = t; for (const id of ['zrob', 'wiecej']) $(id).disabled = t; for (const b of $('odslony').children) b.disabled = t; }

async function doSalonu() {
  const i = $('scena'), s = Math.min(1, 560 / i.naturalWidth), c = document.createElement('canvas'), w = seria.wybor, pl = aktywne.pl;
  c.width = Math.round(i.naturalWidth * s); c.height = Math.round(i.naturalHeight * s); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  const p = pl.wlasne ? null : plytkiStylu(z(K.style, pl.styl));
  zmienWiz({ mini: c.toDataURL('image/jpeg', .75), wiersze: [['Pomieszczenie', z(S.pomieszczenia, w.pomieszczenie).nazwa], ['Styl', p ? z(K.style, pl.styl).nazwa : 'Płytki ze zdjęcia klienta'], ...(p ? PLASZCZYZNY.map((k) => [NAZWY[k], opis(p[k])]) : [])] });
  location.href = 'index.html#zapytaj';
}

function wybranePlytki() {
  if (wybor.styl !== 'wlasne') return { styl: wybor.styl };
  const w = {};
  for (const k of ['sciany', 'podloga']) if (wlasne[k]) w[k] = { zdjecie: wlasne[k], format: $('format-' + k).value };
  return Object.keys(w).length ? { wlasne: w } : null;
}

async function zrob() {
  if (trwa) return;
  blad('');
  const pl = wybranePlytki();
  if (!pl) return blad('Dodaj zdjęcie płytki na ściany albo na podłogę.');
  if (pl.wlasne && !$('zgodaP').checked) return blad('Zaznacz zgodę na wysłanie zdjęć płytek.');
  if (!USTAWIENIA.AI_URL) return blad('Generator wnętrz jest wyłączony w tej wersji demo.');
  zajete(true);
  zdarzenie('ai_generate', { tryb: 'wnetrze', ...wybor });
  const w = { ...wybor }, stop = czekanie('Urządzamy wnętrze', 22);
  if (innerWidth < 1000) $('kadrGlowny').scrollIntoView({ block: 'center' });
  try {
    const blob = await kadr('ogolne', w, pl), { data } = await zmniejsz(blob);
    for (const k of seria?.kadry || []) if (k.url) URL.revokeObjectURL(k.url);
    const k = { id: 'ogolne', nazwa: 'Ujęcie ogólne', pl, blob, url: URL.createObjectURL(blob), wzorzec: data };
    seria = { wybor: w, kadry: [k], spis: blob.spis ? { spis: blob.spis, podpis: blob.podpis } : undefined };
    pokaz(k);
    $('poWnetrzu').hidden = false; $('wiecej').hidden = false; $('zrob').textContent = 'Zrób nowe wnętrze';
    if (innerWidth >= 1000) $('poWnetrzu').scrollIntoView({ block: 'start' });
    $('odslony').replaceChildren(...K.style.filter((s) => s.id !== pl.styl).map((s) => przycisk([s.nazwa], s.id)));
  } catch (e) { blad(BLEDY[e.kod] || 'Nie udało się przygotować wnętrza. Spróbuj ponownie.'); }
  finally { stop(); zajete(false); }
}

/* Dokleja kadry do serii; kazdy liczy sie osobno, wiec awaria jednego nie kasuje reszty. */
async function dorob(lista) {
  if (trwa || !seria) return;
  blad(''); zajete(true);
  const s = seria; s.kadry = s.kadry.filter((k) => !k.padl); s.kadry.push(...lista); rysujPasek();
  if (innerWidth < 1000) $('kadrGlowny').scrollIntoView({ block: 'start' });
  let kod = null, pierwszy = true;
  await Promise.all(lista.map(async (k) => {
    try {
      k.blob = await kadr(k.ujecie, s.wybor, k.pl, s.kadry[0].wzorzec, s.spis); k.url = URL.createObjectURL(k.blob);
      if (pierwszy) { pierwszy = false; pokaz(k); } else rysujPasek();
    } catch (e) { k.padl = true; kod = e.kod || 'model'; rysujPasek(); }
  }));
  if (kod) blad(BLEDY[kod] || 'Jeden z kadrów się nie udał. Kliknij jeszcze raz, żeby go powtórzyć.');
  $('wiecej').hidden = S.ujecia.every((u) => s.kadry.some((k) => k.ujecie === u.id && k.url) || u.id === 'ogolne');
  zajete(false);
}

function chipy(id, lista, pole) {
  const b = $(id); b.append(...lista.map((x) => przycisk([x.nazwa], x.id))); zaznacz(b, wybor[pole]);
  b.addEventListener('click', (e) => { const x = e.target.closest('button'); if (x) { wybor[pole] = x.dataset.id; zaznacz(b, x.dataset.id); if (pole === 'widok') $('poleSwiatlo').hidden = x.dataset.id === 'brak'; } });
}

async function start() {
  try { [S] = await Promise.all([fetch('data/studio.json?v=c9080353').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }), wczytajKatalog()]); }
  catch { return blad('Nie udało się wczytać generatora. Odśwież stronę.'); }
  chipy('pomieszczenia', S.pomieszczenia, 'pomieszczenie'); chipy('widoki', S.widoki, 'widok'); chipy('swiatla', S.swiatla, 'swiatlo');
  const st = $('style'), ikona = document.createElement('span'); ikona.className = 'plus'; ikona.textContent = '+';
  st.append(...K.style.map((s) => przycisk([probki(s), s.nazwa], s.id)), przycisk([ikona, 'Płytka z Twojego zdjęcia'], 'wlasne')); zaznacz(st, wybor.styl);
  st.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { wybor.styl = b.dataset.id; zaznacz(st, wybor.styl); $('wlasnePole').hidden = wybor.styl !== 'wlasne'; } });
  for (const k of ['sciany', 'podloga']) {
    $('format-' + k).append(...Object.entries(K.formaty).filter(([, f]) => !f.ksztalt).map(([id, f]) => new Option(f.nazwa, id)));
    $('plik-' + k).addEventListener('change', async (e) => {
      const p = e.target.files[0]; e.target.value = ''; if (!p) return;
      blad('');
      if (p.size > 25e6) return blad('To zdjęcie jest za duże. Wybierz plik do 25 MB.');
      try { wlasne[k] = (await zmniejsz(p, 700)).data; const i = $('mini-' + k); i.src = wlasne[k]; i.hidden = false; } catch { blad('Nie udało się otworzyć tego pliku. Wybierz zdjęcie JPG, PNG albo WebP.'); }
    });
  }
  $('wnForm').addEventListener('submit', (e) => { e.preventDefault(); zrob(); });
  $('wiecej').addEventListener('click', () => dorob(S.ujecia.filter((u) => u.id !== 'ogolne' && !seria.kadry.some((k) => k.ujecie === u.id && k.url)).map((u) => ({ id: u.id, ujecie: u.id, nazwa: u.nazwa, pl: seria.kadry[0].pl }))));
  $('odslony').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || trwa) return; const jest = seria.kadry.find((k) => k.id === 'w-' + b.dataset.id && k.url); if (jest) pokaz(jest); else dorob([{ id: 'w-' + b.dataset.id, ujecie: 'wariant', nazwa: z(K.style, b.dataset.id).nazwa, pl: { styl: b.dataset.id } }]); });
  $('pobierzWn').addEventListener('click', () => pobierz(aktywne.blob, `wnetrze-${aktywne.id}.${rozszerzenie(aktywne.blob)}`));
  $('wyslijWn').addEventListener('click', doSalonu);
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tel]')) zdarzenie('tel_click'); });
  zdarzenie('generator_open', { tryb: 'wnetrze' });
}
start();
