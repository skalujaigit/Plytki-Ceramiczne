/* Osobna strona kalkulatora (do pokazania na spotkaniu): plytki z wybranego stylu, wymiary lazienki, wynik w paczkach. */
import { wczytajKatalog, K, PLASZCZYZNY, plytka, zTekstu } from './wzory.js?v=947ae3f9';
import { DOMYSLNE, naprawWymiary, policz } from './kalkulator.js?v=947ae3f9';

const $ = (id) => document.getElementById(id), NAZWY = { podloga: 'Podłoga', sciany: 'Ściany', akcent: 'Ściana akcentowa' };
const liczba = (x) => x.toLocaleString('pl-PL', { maximumFractionDigits: 2 });
const paczki = (n) => { const d = n % 10, s = n % 100; return `${n} ${n === 1 ? 'paczka' : d >= 2 && d <= 4 && (s < 12 || s > 14) ? 'paczki' : 'paczek'}`; };
const el = (tag, o = {}, ...d) => { const e = Object.assign(document.createElement(tag), o); e.append(...d); return e; };
let wym = { ...DOMYSLNE }, styl;

function pokaz() {
  for (const b of $('styl').children) b.setAttribute('aria-pressed', String(b.dataset.id === styl.id));
  const w = policz(K, Object.fromEntries(PLASZCZYZNY.map((k) => [k, zTekstu(styl[k])])), wym);
  $('tabM2').replaceChildren(...w.wiersze.map((r) => el('tr', {}, el('th', { scope: 'row', textContent: NAZWY[r.s] }), el('td', { textContent: liczba(r.m2) + ' m²' }), el('td', { textContent: liczba(r.razem) + ' m²' }))));
  const wiersz = (n, d, v) => el('tr', {}, el('th', { scope: 'row' }, n, el('small', { textContent: d })), el('td', { textContent: v }));
  $('tabZakup').replaceChildren(
    ...w.zakup.map((z) => wiersz(plytka(z.id).nazwa, `${K.formaty[z.format].nazwa}, ${liczba(z.m2)} m² z zapasem, ${liczba(z.wPaczce)} m² w paczce`, paczki(z.paczki))),
    wiersz('Klej', `około ${w.worki} x 25 kg`, w.klej + ' kg'), wiersz('Fuga', 'razem na wszystkie powierzchnie', w.fuga + ' kg'));
}

await wczytajKatalog();
styl = K.style[0];
$('styl').append(...K.style.map((s) => { const b = el('button', { type: 'button', textContent: s.nazwa }); b.dataset.id = s.id; b.addEventListener('click', () => { styl = s; pokaz(); }); return b; }));
const f = $('wymiary'), wpisz = () => { for (const i of f.elements) if (i.name) i.value = liczba(wym[i.name]); };
f.addEventListener('input', (e) => { const v = parseFloat(e.target.value.replace(',', '.')); if (Number.isFinite(v)) { wym = naprawWymiary({ ...wym, [e.target.name]: v }); pokaz(); } });
f.addEventListener('focusout', wpisz);
f.addEventListener('focusin', (e) => e.target.select?.());
wpisz(); pokaz();
