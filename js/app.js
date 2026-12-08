import { wczytajKatalog, K, PLASZCZYZNY, plytka, dozwoloneUklady, drugieDo, opis, plotno, zTekstu } from './wzory.js';
import { stan, start, sledz, zmienPlytke, zmienWymiary, wynik, link, liczba, paczki, NAZWY } from './stan.js';
import { zdarzenie } from './ustawienia.js';

const $ = (id) => document.getElementById(id);
const el = (tag, o = {}, ...d) => { const e = document.createElement(tag); for (const k in o) k in e ? (e[k] = o[k]) : e.setAttribute(k, o[k]); e.append(...d); return e; };
const mini = (id) => `assets/plytki/mini/${id}.webp`;
const wcisniety = (b, t) => b.setAttribute('aria-pressed', String(!!t));

let dymekT;
export function dymek(t) { const d = $('dymek'); d.textContent = t; d.classList.add('widac'); clearTimeout(dymekT); dymekT = setTimeout(() => d.classList.remove('widac'), 2600); }
export function pobierz(blob, nazwa) { const u = URL.createObjectURL(blob), a = el('a', { href: u, download: nazwa }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

const IKONY = {
  prosty: 'M1 9h24M1 17h24M13 1v24', cegielka2: 'M1 9h24M1 17h24M13 1v8M7 9v8M19 9v8M13 17v8', cegielka3: 'M1 9h24M1 17h24M6 1v8M14 9v8M22 17v8',
  pionowo: 'M9 1v24M17 1v24M1 13h24', jodelka: 'M1 13l6 6 6-6 6 6 6-6M1 5l6 6 6-6 6 6 6-6M1 21l4 4M9 25l4-4 4 4M21 25l4-4', karo: 'M13 1L1 13l12 12 12-12zM1 1l24 24M25 1L1 25', szachownica: 'M1 1h12v12h12v12H13V13H1z',
};

/* ---------- konfigurator ---------- */
const LAZIENKI = ['wanna', 'umywalka'];
let zakladka = 'podloga', widok = 'wanna', cieple = false, pora = false;
const naZdjeciu = () => LAZIENKI.includes(widok);

/* Lista przyciskow budowana raz na zestaw opcji: przy zmianie wyboru zostaje ten sam przycisk, wiec fokus klawiatury nie ucieka. */
function lista(box, opcje, wybrane, zrob, klik) {
  const klucz = opcje.join('|');
  if (box.dataset.klucz !== klucz) {
    box.dataset.klucz = klucz;
    box.replaceChildren(...opcje.map((id) => { const b = zrob(id); b.type = 'button'; b.dataset.id = id; b.addEventListener('click', () => klik(id)); return b; }));
  }
  for (const b of box.children) wcisniety(b, b.dataset.id === wybrane);
}
const kafelek = (id) => el('button', {}, el('img', { src: mini(id), alt: '', width: 176, height: 176, loading: 'lazy' }), el('span', { textContent: plytka(id).nazwa }));
function zmien(z) { zmienPlytke(zakladka, z); zdarzenie('config_change', { powierzchnia: zakladka, ...z }); }

function panel() {
  const c = stan.plytki[zakladka], p = plytka(c.plytka);
  const z = $('zakladki');
  if (!z.children.length) z.append(...PLASZCZYZNY.map((k) => { const b = el('button', { type: 'button' }, el('img', { alt: '', width: 176, height: 34 }), el('span', { textContent: NAZWY[k] })); b.dataset.id = k; b.addEventListener('click', () => { zakladka = k; panel(); plaski(); }); return b; }));
  for (const b of z.children) { wcisniety(b, b.dataset.id === zakladka); b.firstChild.src = mini(stan.plytki[b.dataset.id].plytka); }

  lista($('wzory'), K.plytki.map((x) => x.id), c.plytka, kafelek, (id) => zmien({ plytka: id }));
  lista($('formaty'), p.formaty, c.format, (id) => el('button', { textContent: K.formaty[id].nazwa }), (id) => zmien({ format: id }));
  lista($('uklady'), dozwoloneUklady(c.format).filter((u) => u !== 'szachownica' || drugieDo(c).length), c.uklad, (id) => {
    const b = el('button');
    b.innerHTML = `<svg viewBox="0 0 26 26" fill="${id === 'szachownica' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 1h24v24H1z" fill="none"/><path d="${IKONY[id]}"/></svg>`;
    b.append(K.uklady[id].nazwa);
    return b;
  }, (id) => zmien({ uklad: id }));
  $('poleDruga').hidden = c.uklad !== 'szachownica';
  if (c.uklad === 'szachownica') lista($('druga'), drugieDo(c).map((x) => x.id), c.druga, kafelek, (id) => zmien({ druga: id }));
  $('poleWyk').hidden = p.wykonczenia.length < 2;
  lista($('wykonczenia'), p.wykonczenia, c.wyk, (id) => el('button', { textContent: K.wykonczenia[id].nazwa }), (id) => zmien({ wyk: id }));
  lista($('fugi'), Object.keys(K.fugi), c.fuga, (id) => { const i = el('i'); i.style.background = K.fugi[id].kolor; return el('button', {}, i, K.fugi[id].nazwa); }, (id) => zmien({ fuga: id }));
  $('szer').value = c.szer;
  $('szerWynik').textContent = c.szer + ' mm';
  $('opisWyboru').textContent = `${NAZWY[zakladka]}: ${opis(c)}.`;
}

let plaskiNr = 0;
async function plaski() {
  if (naZdjeciu()) return;
  const nr = ++plaskiNr, b = $('ekran').getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(b.width * dpr), h = Math.round(b.height * dpr);
  if (!w || !h) return;
  const c = stan.plytki[zakladka], drobna = K.formaty[c.format].a < 35, m = widok === 'wzor' ? (drobna ? 1.8 : 3.4) : (drobna ? .5 : 1.1);
  try {
    const n = await plotno(c, w / h >= 1 ? m : m * w / h, w / h >= 1 ? m * h / w : m, (w / h >= 1 ? w : h) / m);
    if (nr !== plaskiNr) return;
    const p = $('plotnoPlaskie'); p.width = n.width; p.height = n.height; p.getContext('2d').drawImage(n, 0, 0);
    $('ekranInfo').textContent = '';
  } catch { $('ekranInfo').textContent = 'Nie udało się wczytać wzoru. Sprawdź połączenie i wybierz płytkę jeszcze raz.'; }
}
function ustawWidok(w) {
  widok = w;
  for (const b of $('widoki').children) wcisniety(b, b.dataset.widok === w);
  $('plotnoFoto').hidden = $('lampa').hidden = !naZdjeciu();
  $('plotnoPlaskie').hidden = naZdjeciu();
  naZdjeciu() ? foto() : plaski();
}
/* Wybrane plytki na zdjeciu lazienki. Zmiany w trakcie liczenia zbieraja sie w jedna, zeby suwak i szybkie klikanie nie tworzyly kolejki. */
let fotoTrwa = false, fotoJeszcze = false, fotoPokazane = '';
async function foto() {
  if (!pora || !naZdjeciu()) return;
  if (fotoTrwa) { fotoJeszcze = true; return; }
  fotoTrwa = true;
  try {
    const { komponuj, uloz } = await import('./zdjecie.js');
    do {
      fotoJeszcze = false;
      const id = widok, c = await komponuj(id, stan.plytki);
      if (!naZdjeciu() || id !== widok) { fotoJeszcze = naZdjeciu(); continue; }
      const p = $('plotnoFoto'), x = c.getContext('2d');
      if (cieple) { x.globalCompositeOperation = 'multiply'; x.fillStyle = '#fff0dc'; x.fillRect(0, 0, c.width, c.height); }
      if (fotoPokazane === id) await uloz(p.getContext('2d'), c, 320);
      else { p.width = c.width; p.height = c.height; p.getContext('2d').drawImage(c, 0, 0); fotoPokazane = id; }
      $('ekranInfo').textContent = '';
    } while (fotoJeszcze);
  } catch (e) {
    console.warn('[podglad]', e);
    if (fotoPokazane) dymek('Nie udało się wczytać wzoru. Wybierz go jeszcze raz.'); else $('ekranInfo').textContent = 'Nie udało się wczytać podglądu. Sprawdź połączenie i odśwież stronę.';
  } finally { fotoTrwa = false; }
}

/* ---------- kalkulator ---------- */
function kalkulator() {
  const w = wynik();
  $('tabM2').replaceChildren(...w.wiersze.map((r) => el('tr', {}, el('th', { scope: 'row', textContent: NAZWY[r.s] }), el('td', { textContent: liczba(r.m2) + ' m²' }), el('td', { textContent: liczba(r.razem) + ' m²' }))));
  const wiersz = (n, d, v) => el('tr', {}, el('th', { scope: 'row' }, n, el('small', { textContent: d })), el('td', { textContent: v }));
  $('tabZakup').replaceChildren(
    ...w.zakup.map((z) => wiersz(plytka(z.id).nazwa, `${K.formaty[z.format].nazwa}, ${liczba(z.m2)} m² z zapasem, ${liczba(z.wPaczce)} m² w paczce`, paczki(z.paczki))),
    wiersz('Klej', `około ${w.worki} x 25 kg`, w.klej + ' kg'), wiersz('Fuga', 'razem na wszystkie powierzchnie', w.fuga + ' kg'));
}
function wymiary() {
  const f = $('wymiary');
  const wpisz = (pomin) => { for (const i of f.elements) if (i.name && i !== pomin) i.value = liczba(stan.wym[i.name]); };
  wpisz();
  f.addEventListener('input', (e) => { const v = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(v)) { zmienWymiary({ [e.target.name]: v }); zdarzenie('config_change', { wymiar: e.target.name }); } });
  f.addEventListener('focusout', () => wpisz());
  f.addEventListener('focusin', (e) => e.target.select?.());
}

/* ---------- hero: te same plytki ukladane na zdjeciu ---------- */
function hero() {
  const box = $('heroStyle'), ctx = $('heroPlotno').getContext('2d');
  let nr = 0, ruszone = false;
  const style = [{ id: 'oryginal', nazwa: 'Oryginał' }, ...K.style];
  async function poloz(s) {
    const n = ++nr;
    for (const b of box.children) wcisniety(b, b.dataset.id === s.id);
    const { komponuj, uloz, wczytajZdjecie } = await import('./zdjecie.js');
    const c = s.id === 'oryginal' ? (await wczytajZdjecie('wanna')).foto : await komponuj('wanna', Object.fromEntries(PLASZCZYZNY.map((k) => [k, zTekstu(s[k])])));
    if (n === nr) await uloz(ctx, c);
  }
  box.append(...style.map((s) => { const b = el('button', { type: 'button', textContent: s.nazwa }); b.dataset.id = s.id; wcisniety(b, s.id === 'oryginal'); b.addEventListener('click', () => { ruszone = true; poloz(s).catch(() => dymek('Nie udało się wczytać wzoru. Spróbuj jeszcze raz.')); }); return b; }));
  // raz, po zaladowaniu strony, pokazujemy na czym polega narzedzie
  const pokaz = () => setTimeout(() => { if (!ruszone && scrollY < innerHeight * .6 && !document.hidden) poloz(K.style.find((s) => s.id === 'glamour')).catch(() => {}); }, 1800);
  document.readyState === 'complete' ? pokaz() : addEventListener('load', pokaz, { once: true });
}

/* ---------- start ---------- */
async function obrazPodgladu() {
  const zr = naZdjeciu() ? $('plotnoFoto') : $('plotnoPlaskie'), s = Math.max(1, 1400 / zr.width), w = Math.round(zr.width * s), h = Math.round(zr.height * s), pas = 132;
  const c = el('canvas', { width: w, height: h + pas }), x = c.getContext('2d');
  x.fillStyle = '#111'; x.fillRect(0, 0, w, h + pas);
  x.drawImage(zr, 0, 0, w, h);
  x.fillStyle = '#f3bb34'; x.font = '500 30px Oswald, sans-serif'; x.fillText('SALON PŁYTEK CERAMICZNYCH TOMASZ PAWLAK', 32, h + 54);
  x.fillStyle = '#fff'; x.font = '400 24px Barlow, sans-serif';
  x.fillText(naZdjeciu() ? PLASZCZYZNY.map((k) => `${NAZWY[k]}: ${plytka(stan.plytki[k].plytka).nazwa}`).join(', ') : opis(stan.plytki[zakladka]), 32, h + 98, w - 64);
  return c;
}

async function init() {
  try { await wczytajKatalog(); } catch { $('ekranInfo').textContent = 'Nie udało się wczytać płytek. Odśwież stronę.'; return; }
  start();
  hero(); panel(); wymiary(); kalkulator();

  sledz((co) => {
    if (PLASZCZYZNY.includes(co)) { panel(); kalkulator(); foto(); if (co === zakladka) plaski(); }
    if (co === 'wym') kalkulator();
  });
  $('szer').addEventListener('input', (e) => zmien({ szer: +e.target.value }));
  $('wszedzie').addEventListener('click', () => { const c = stan.plytki[zakladka]; for (const k of PLASZCZYZNY) if (k !== zakladka) zmienPlytke(k, { ...c }); dymek('Ta sama płytka jest teraz wszędzie'); });
  $('widoki').addEventListener('click', (e) => { const w = e.target.closest('button')?.dataset.widok; if (w) ustawWidok(w); });
  $('lampa').addEventListener('click', () => { cieple = !cieple; wcisniety($('lampa'), cieple); foto(); });
  $('kopiujLink').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link()); dymek('Link do zestawienia skopiowany'); }
    catch { prompt('Skopiuj link do zestawienia:', link()); }
  });
  $('pobierzPodglad').addEventListener('click', async () => (await obrazPodgladu()).toBlob((b) => b && pobierz(b, 'plytki-salon-pawlak.png'), 'image/png'));
  let tr; addEventListener('resize', () => { clearTimeout(tr); tr = setTimeout(plaski, 200); });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-tel]')) zdarzenie('tel_click'); });

  const raz = (id, f, m = '500px') => { const o = new IntersectionObserver((x) => { if (x.some((i) => i.isIntersecting)) { o.disconnect(); f(); } }, { rootMargin: m }); o.observe($(id)); };
  raz('ekran', () => { pora = true; foto(); });
  raz('dobierz', () => zdarzenie('generator_open'), '0px');
  raz('u-ciebie', () => import('./wizualizacja.js').then((m) => m.start()), '900px');
  raz('zapytaj', () => import('./zapytanie.js').then((m) => m.start()), '900px');
  // dolny pasek chowa sie przy formularzu, zeby nie zaslanial pol
  new IntersectionObserver((x) => $('pasek').classList.toggle('schowaj', x[0].isIntersecting), { rootMargin: '-35% 0px 0px' }).observe($('zapytaj'));
}
init();
