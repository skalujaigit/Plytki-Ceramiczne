/* Generator wnętrz: jedno zdjęcie od zera, potem kolejne kadry tego samego pomieszczenia i inne odsłony kolorystyczne (logika z dema). */
import S from '../dane/studio.json';
import { K, PLASZCZYZNY, opis, plotno } from './wzory.js';
import { zapisz } from './stan.js';
import { USTAWIENIA, zdarzenie } from '../dane/ustawienia';
import { $, pobierz, plytkiStylu, zmniejsz, czekanie, zapytajWorker, rozszerzenie, mini, oglos, przewin, KOMUNIKATY } from './wspolne.js';

const NAZWY = { podloga: 'Podłoga', sciany: 'Ściany', akcent: 'Akcent' };
const BLEDY = { ...KOMUNIKATY, zdjecie: 'Tego zdjęcia płytki nie da się użyć. Wybierz inne, najlepiej JPG zrobione na wprost.', odmowa: 'Nie udało się przygotować tego wnętrza. Spróbuj ponownie.' };
const korzen = $('generator'), f = $('wnForm');
const wlasne = { sciany: null, podloga: null };
let seria = null, aktywne = null, trwa = false; // seria = { wybor, spis, kadry: [{ id, nazwa, pl, blob, url }] }

const blad = (t) => { $('wnBlad').textContent = t || ''; $('wnBlad').hidden = !t; if (t) $('wnBlad').scrollIntoView({ block: 'nearest' }); };
const z = (lista, id) => lista.find((x) => x.id === id);
const wybor = () => ({ pomieszczenie: f.elements.pomieszczenie.value, styl: f.elements.styl.value, widok: f.elements.widok.value, swiatlo: f.elements.swiatlo.value });
const przycisk = (tresc, id) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.append(...tresc); return b; };

const probkiModelu = new Map();
async function probkiDla(idStylu) {
  if (!probkiModelu.has(idStylu)) {
    const p = plytkiStylu(z(K.style, idStylu)), o = {};
    for (const k of PLASZCZYZNY) o[k] = (await plotno(p[k], 1.6, 1.6, 400)).toDataURL('image/jpeg', 0.84);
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
  const sc = $('scena');
  sc.removeAttribute('srcset'); sc.removeAttribute('sizes'); sc.src = k.url;
  sc.alt = `${z(S.pomieszczenia, seria.wybor.pomieszczenie).nazwa}, ${k.nazwa.toLowerCase()}`;
  $('przykladZnak').hidden = true;
  rysujPasek();
  for (const b of $('odslony').children) b.setAttribute('aria-pressed', String('w-' + b.dataset.id === k.id));
}
function rysujPasek() {
  $('kadry').replaceChildren(...seria.kadry.map((k) => {
    const opisK = Object.assign(document.createElement('span'), { textContent: k.nazwa });
    const b = przycisk(k.url ? [Object.assign(new Image(), { src: k.url, alt: '' }), opisK] : [Object.assign(document.createElement('span'), { className: 'pusty', textContent: k.padl ? 'Nie wyszło' : 'Robimy zdjęcie' }), opisK], k.id);
    b.disabled = !k.url; b.setAttribute('aria-pressed', String(k === aktywne));
    b.addEventListener('click', () => pokaz(k));
    return b;
  }));
}
function zajete(t) {
  trwa = t;
  for (const id of ['zrob', 'wiecej']) $(id).disabled = t;
  for (const b of $('odslony').children) b.disabled = t;
}

function doSalonu() {
  const w = seria.wybor, pl = aktywne.pl, p = pl.wlasne ? null : plytkiStylu(z(K.style, pl.styl));
  zapisz('wiz', {
    tytul: 'Wizualizacja wnętrza',
    mini: mini($('scena'), 560),
    wiersze: [['Pomieszczenie', z(S.pomieszczenia, w.pomieszczenie).nazwa], ['Kadr', aktywne.nazwa], ['Styl', p ? z(K.style, pl.styl).nazwa : 'Płytki ze zdjęcia klienta'], ...(p ? PLASZCZYZNY.map((k) => [NAZWY[k], opis(p[k])]) : [])],
  });
  location.href = '/kontakt/#formularz';
}

function wybranePlytki(w) {
  if (w.styl !== 'wlasne') return { styl: w.styl };
  const o = {};
  for (const k of ['sciany', 'podloga']) if (wlasne[k]) o[k] = { zdjecie: wlasne[k], format: $('format-' + k).value };
  return Object.keys(o).length ? { wlasne: o } : null;
}

async function zrob() {
  if (trwa) return;
  blad('');
  const w = wybor(), pl = wybranePlytki(w);
  if (!USTAWIENIA.AI_URL) return blad('Generator wnętrz jest chwilowo wyłączony. Zadzwoń do salonu, chętnie doradzimy.');
  if (!pl) return blad('Dodaj zdjęcie płytki na ściany albo na podłogę.');
  if (pl.wlasne && !$('zgodaP').checked) { $('zgodaP').focus(); return blad('Zaznacz zgodę na wysłanie zdjęć płytek.'); }
  zajete(true);
  zdarzenie('ai_generate', { tryb: 'wnetrze', ...w });
  const stop = czekanie(korzen, 'Urządzamy wnętrze', 22);
  if (innerWidth < 1000) przewin($('kadrGlowny'), 'center');
  try {
    const blob = await kadr('ogolne', w, pl), { data } = await zmniejsz(blob);
    for (const k of seria?.kadry || []) if (k.url) URL.revokeObjectURL(k.url);
    const k = { id: 'ogolne', ujecie: 'ogolne', nazwa: 'Ujęcie ogólne', pl, blob, url: URL.createObjectURL(blob), wzorzec: data };
    seria = { wybor: w, kadry: [k], spis: blob.spis ? { spis: blob.spis, podpis: blob.podpis } : undefined };
    $('odslony').replaceChildren(...K.style.filter((s) => s.id !== pl.styl).map((s) => przycisk([s.nazwa], s.id)));
    pokaz(k);
    $('poWnetrzu').hidden = false; $('wiecej').hidden = false; $('zrob').textContent = 'Zrób nowe wnętrze';
    oglos(korzen, 'Wnętrze gotowe. Możesz je pobrać, wysłać do salonu albo obejrzeć z innych stron.');
    if (innerWidth >= 1000) przewin($('poWnetrzu'));
  } catch (e) {
    const t = BLEDY[e.kod] || 'Nie udało się przygotować wnętrza. Spróbuj ponownie.';
    blad(t); oglos(korzen, t);
  } finally { stop(); zajete(false); }
}

/* Dokleja kadry do serii; każdy liczy się osobno, więc awaria jednego nie kasuje reszty. */
async function dorob(lista) {
  if (trwa || !seria) return;
  blad(''); zajete(true);
  const s = seria;
  s.kadry = s.kadry.filter((k) => !k.padl); s.kadry.push(...lista); rysujPasek();
  if (innerWidth < 1000) przewin($('kadrGlowny'));
  oglos(korzen, lista.length > 1 ? `Robimy ${lista.length} nowe zdjęcia. Pojawią się po kolei pod obrazem.` : 'Robimy nowe zdjęcie.');
  let kod = null, pierwszy = true;
  await Promise.all(lista.map(async (k) => {
    try {
      k.blob = await kadr(k.ujecie, s.wybor, k.pl, s.kadry[0].wzorzec, s.spis); k.url = URL.createObjectURL(k.blob);
      if (pierwszy) { pierwszy = false; pokaz(k); } else rysujPasek();
    } catch (e) { k.padl = true; kod = e.kod || 'model'; rysujPasek(); }
  }));
  if (kod) blad(BLEDY[kod] || 'Jeden z kadrów się nie udał. Kliknij jeszcze raz, żeby go powtórzyć.');
  else oglos(korzen, 'Nowe zdjęcia gotowe.');
  $('wiecej').hidden = S.ujecia.every((u) => u.id === 'ogolne' || s.kadry.some((k) => k.ujecie === u.id && k.url));
  zajete(false);
}

f.addEventListener('change', (e) => {
  const n = e.target.name;
  if (n === 'widok') $('poleSwiatlo').hidden = e.target.value === 'brak';
  if (n === 'styl') $('wlasnePole').hidden = e.target.value !== 'wlasne';
});
for (const k of ['sciany', 'podloga']) {
  $('plik-' + k).addEventListener('change', async (e) => {
    const p = e.target.files[0]; e.target.value = ''; if (!p) return;
    blad('');
    if (p.size > 25e6) return blad('To zdjęcie jest za duże. Wybierz plik do 25 MB.');
    try { wlasne[k] = (await zmniejsz(p, 700)).data; const i = $('mini-' + k); i.src = wlasne[k]; i.hidden = false; }
    catch { blad('Nie udało się otworzyć tego pliku. Wybierz zdjęcie JPG, PNG albo WebP.'); }
  });
}
f.addEventListener('submit', (e) => { e.preventDefault(); zrob(); });
$('wiecej').addEventListener('click', () => dorob(S.ujecia.filter((u) => u.id !== 'ogolne' && !seria.kadry.some((k) => k.ujecie === u.id && k.url)).map((u) => ({ id: u.id, ujecie: u.id, nazwa: u.nazwa, pl: seria.kadry[0].pl }))));
$('odslony').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || trwa) return;
  const jest = seria.kadry.find((k) => k.id === 'w-' + b.dataset.id && k.url);
  if (jest) pokaz(jest); else dorob([{ id: 'w-' + b.dataset.id, ujecie: 'wariant', nazwa: z(K.style, b.dataset.id).nazwa, pl: { styl: b.dataset.id } }]);
});
$('pobierzWn').addEventListener('click', () => pobierz(aktywne.blob, `wnetrze-${aktywne.id}.${rozszerzenie(aktywne.blob)}`));
$('wyslijWn').addEventListener('click', doSalonu);
if (!USTAWIENIA.AI_URL) blad('Generator wnętrz jest chwilowo wyłączony. Zadzwoń do salonu, chętnie doradzimy.');
const o = new IntersectionObserver((x) => { if (x.some((i) => i.isIntersecting)) { o.disconnect(); zdarzenie('generator_open', { tryb: 'wnetrze' }); } }, { rootMargin: '-20% 0px' });
o.observe(korzen);
