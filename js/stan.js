/* Wspolny stan: plytki na trzech powierzchniach, wymiary i ostatnia wizualizacja. Zapis w localStorage i w linku. */
import { K, PLASZCZYZNY, naTekst, zTekstu, napraw, opis, plytka } from './wzory.js';
import { DOMYSLNE, naprawWymiary, policz } from './kalkulator.js';

const KLUCZ = 'pawlak-zestawienie', PARAM = { podloga: 'p', sciany: 's', akcent: 'a' };
export const NAZWY = { podloga: 'Podłoga', sciany: 'Ściany', akcent: 'Ściana akcentowa' };
const START = { podloga: 'dab.20x120.cegielka3.szara.2.mat', sciany: 'marmur-bialy.60x120.prosty.biala.2.satyna', akcent: 'marmur-czarny.60x120.prosty.czarna.2.poler' };

export const stan = { plytki: {}, wym: { ...DOMYSLNE }, wiz: null };
const sluchacze = new Set();
export const sledz = (f) => sluchacze.add(f);

export function start() {
  const q = new URLSearchParams(location.search);
  let z = {};
  if (q.has('p') || q.has('s') || q.has('a') || q.has('w')) {
    z = { p: q.get('p'), s: q.get('s'), a: q.get('a'), w: q.get('w') };
  } else {
    try { z = JSON.parse(localStorage.getItem(KLUCZ)) || {}; } catch { /* brak zapisu albo tryb prywatny */ }
  }
  for (const k of PLASZCZYZNY) stan.plytki[k] = zTekstu(z[PARAM[k]] || START[k]);
  const w = String(z.w || '').split('x');
  if (w.length === 6) stan.wym = naprawWymiary(Object.fromEntries(Object.keys(DOMYSLNE).map((k, i) => [k, w[i]])));
}

const zapis = () => ({ ...Object.fromEntries(PLASZCZYZNY.map((k) => [PARAM[k], naTekst(stan.plytki[k])])), w: Object.keys(DOMYSLNE).map((k) => stan.wym[k]).join('x') });
export const link = () => `${location.origin}${location.pathname}?${new URLSearchParams(zapis())}#dobierz`;

function oglos(co) {
  try { localStorage.setItem(KLUCZ, JSON.stringify(zapis())); } catch { /* tryb prywatny */ }
  // link z parametrami raz wczytany przestaje rzadzic, gdy klient cos zmieni
  if (location.search.match(/[?&][psaw]=/)) history.replaceState(null, '', location.pathname + location.hash);
  for (const f of sluchacze) f(co);
}
export function zmienPlytke(k, zmiana) { stan.plytki[k] = napraw({ ...stan.plytki[k], ...zmiana }); oglos(k); }
export function zmienWymiary(w) { stan.wym = naprawWymiary({ ...stan.wym, ...w }); oglos('wym'); }
export function zmienWiz(w) { stan.wiz = w; for (const f of sluchacze) f('wiz'); }

export const wynik = () => policz(K, stan.plytki, stan.wym);
export const liczba = (x, m = 2) => x.toLocaleString('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: m });
export function paczki(n) {
  const d = n % 10, s = n % 100;
  return `${n} ${n === 1 ? 'paczka' : d >= 2 && d <= 4 && (s < 12 || s > 14) ? 'paczki' : 'paczek'}`;
}

/* Wiersze zestawienia dla klienta i dla salonu. */
export function zestawienie() {
  const w = wynik(), o = [];
  for (const r of w.wiersze) o.push([NAZWY[r.s], `${opis(stan.plytki[r.s])}. ${liczba(r.m2)} m², z zapasem ${liczba(r.razem)} m²`]);
  o.push(['Do zamówienia', w.zakup.map((z) => `${plytka(z.id).nazwa} ${K.formaty[z.format].nazwa}: ${paczki(z.paczki)}`).join('; ')]);
  o.push(['Łazienka', `${liczba(stan.wym.dl)} x ${liczba(stan.wym.sz)} m, płytki do ${liczba(stan.wym.wy)} m`]);
  if (stan.wiz) o.push(['Wizualizacja', stan.wiz.opis]);
  return o;
}
