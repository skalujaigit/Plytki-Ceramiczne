/* Kalkulator płytek: styl podpowiada płytki, format i układ dla każdej powierzchni, klient może je zmienić. Liczy kalkulator.js (ten sam co w demie). */
import { K, PLASZCZYZNY, plytka, zTekstu, napraw, dozwoloneUklady } from './wzory.js';
import { DOMYSLNE, naprawWymiary, policz } from './kalkulator.js';
import { zapisz } from './stan.js';

const $ = (id) => document.getElementById(id), NAZWY = { podloga: 'Podłoga', sciany: 'Ściany', akcent: 'Ściana akcentowa' };
const liczba = (x) => x.toLocaleString('pl-PL', { maximumFractionDigits: 2 });
const paczki = (n) => { const d = n % 10, s = n % 100; return `${n} ${n === 1 ? 'paczka' : d >= 2 && d <= 4 && (s < 12 || s > 14) ? 'paczki' : 'paczek'}`; };
const el = (tag, o = {}, ...d) => { const e = Object.assign(document.createElement(tag), o); e.append(...d); return e; };
const f = $('kalkulator');
let wym = { ...DOMYSLNE }, ustaw = {}, wynik = null, ogloszenieT;

const styl = () => K.style.find((s) => s.id === f.elements.styl.value) || K.style[0];
const opcje = (sel, lista, wartosc) => { sel.replaceChildren(...lista.map(([v, n]) => new Option(n, v, false, v === wartosc))); };

/* Ustawia selecty powierzchni tak, żeby zawsze dało się policzyć (napraw() pilnuje formatu i układu dozwolonego dla płytki). */
function odswiezPowierzchnie() {
  for (const k of PLASZCZYZNY) {
    const c = ustaw[k], p = plytka(c.plytka);
    opcje($('format-' + k), p.formaty.map((id) => [id, K.formaty[id].nazwa]), c.format);
    opcje($('uklad-' + k), dozwoloneUklady(c.format).map((id) => [id, K.uklady[id].nazwa]), c.uklad);
    $('plytka-' + k).textContent = p.nazwa + (c.druga ? ' i ' + plytka(c.druga).nazwa.toLowerCase() : '');
  }
}

function pokaz() {
  wynik = policz(K, ustaw, wym);
  $('tabM2').replaceChildren(...wynik.wiersze.map((r) => el('tr', {},
    el('th', { scope: 'row' }, NAZWY[r.s], el('small', { textContent: `${K.formaty[ustaw[r.s].format].nazwa}, ${K.uklady[ustaw[r.s].uklad].nazwa.toLowerCase()}, zapas ${Math.round(r.zapas * 100)}%` })),
    el('td', { textContent: liczba(r.m2) + ' m²' }), el('td', { textContent: liczba(r.razem) + ' m²' }))));
  const wiersz = (n, d, v) => el('tr', {}, el('th', { scope: 'row' }, n, el('small', { textContent: d })), el('td', { textContent: v }));
  $('tabZakup').replaceChildren(
    ...wynik.zakup.map((z) => wiersz(plytka(z.id).nazwa, `${K.formaty[z.format].nazwa}, ${liczba(z.m2)} m² z zapasem, ${liczba(z.wPaczce)} m² w paczce`, paczki(z.paczki))),
    wiersz('Klej', `około ${wynik.worki} x 25 kg`, wynik.klej + ' kg'), wiersz('Fuga', 'razem na wszystkie powierzchnie', wynik.fuga + ' kg'));
  clearTimeout(ogloszenieT);
  ogloszenieT = setTimeout(() => { $('kalkOgloszenie').textContent = `Razem ${liczba(wynik.suma)} metrów kwadratowych. Do zamówienia: ${wynik.zakup.map((z) => `${plytka(z.id).nazwa}, ${paczki(z.paczki)}`).join('; ')}.`; }, 800);
}

function zeStylu() {
  ustaw = Object.fromEntries(PLASZCZYZNY.map((k) => [k, zTekstu(styl()[k])]));
  odswiezPowierzchnie(); pokaz();
}

const wpisz = () => { for (const i of $('wymiary').elements) if (i.name) i.value = liczba(wym[i.name]); };
$('wymiary').addEventListener('input', (e) => {
  const v = parseFloat(e.target.value.replace(',', '.'));
  if (Number.isFinite(v)) { wym = naprawWymiary({ ...wym, [e.target.name]: v }); pokaz(); }
});
$('wymiary').addEventListener('focusout', wpisz);
$('wymiary').addEventListener('focusin', (e) => e.target.select?.());
f.addEventListener('submit', (e) => e.preventDefault());
f.addEventListener('change', (e) => {
  const n = e.target.name || e.target.id;
  if (n === 'styl') return zeStylu();
  const [pole, k] = n.split('-');
  if ((pole === 'format' || pole === 'uklad') && ustaw[k]) {
    ustaw[k] = napraw({ ...ustaw[k], [pole]: e.target.value });
    odswiezPowierzchnie(); pokaz();
  }
});

$('wyslijKalk').addEventListener('click', (e) => {
  e.preventDefault();
  const w = wym;
  zapisz('kalk', {
    tytul: 'Wynik kalkulatora płytek',
    wiersze: [
      ['Wymiary', `${liczba(w.dl)} x ${liczba(w.sz)} m, płytki do ${liczba(w.wy)} m, drzwi: ${w.drzwi}, okna: ${liczba(w.okno)} m², pod wanną: ${liczba(w.wanna)} m²`],
      ['Styl', styl().nazwa],
      ...wynik.wiersze.map((r) => [NAZWY[r.s], `${plytka(ustaw[r.s].plytka).nazwa}, ${K.formaty[ustaw[r.s].format].nazwa}, układ ${K.uklady[ustaw[r.s].uklad].nazwa.toLowerCase()}: ${liczba(r.m2)} m², z zapasem ${liczba(r.razem)} m²`]),
      ['Do zamówienia', wynik.zakup.map((z) => `${plytka(z.id).nazwa} ${K.formaty[z.format].nazwa}: ${paczki(z.paczki)} (${liczba(z.m2)} m²)`).join('; ')],
      ['Klej i fuga', `około ${wynik.klej} kg kleju i ${wynik.fuga} kg fugi`],
    ],
  });
  location.href = e.currentTarget.href;
});

wpisz(); zeStylu();
