/* Zapytanie o cenę: walidacja przy polach, dołączona wizualizacja i wynik kalkulatora, wysyłka do Workera formularza.
   Gdy FORMULARZ_URL jest pusty, nie udajemy wysyłki: proponujemy telefon albo e-mail z gotową treścią. */
import { czytaj, zapisz } from './stan.js';
import { USTAWIENIA, zdarzenie } from '../dane/ustawienia';

const $ = (id) => document.getElementById(id);
const f = $('lead'), guzik = $('leadWyslij'), MAIL = f.dataset.mail, TEL = f.dataset.tel;
const pole = (t, txt) => Object.assign(document.createElement(t), { textContent: txt });
let token = '', tsId = null;

function zalaczniki() {
  const wiz = czytaj('wiz'), kalk = czytaj('kalk');
  for (const [id, z] of [['zalWiz', wiz], ['zalKalk', kalk]]) {
    const box = $(id); box.hidden = !z;
    if (!z) continue;
    box.querySelector('h3').textContent = z.tytul;
    box.querySelector('dl').replaceChildren(...z.wiersze.map(([a, b]) => { const d = document.createElement('div'); d.append(pole('dt', a), pole('dd', b)); return d; }));
    const img = box.querySelector('img');
    if (img) { img.hidden = !z.mini; if (z.mini) img.src = z.mini; }
  }
  $('bezZal').hidden = !!(wiz || kalk);
  return { wiz, kalk };
}

const CZYSTY_TEL = (t) => t.replace(/[\s().-]/g, '').replace(/^(\+|00)48/, '');
export function sprawdz(d) {
  const zle = {};
  if (d.imie.length < 2) zle.imie = 'Wpisz imię.';
  if (!/^\+?\d{9,14}$/.test(CZYSTY_TEL(d.telefon))) zle.telefon = 'Wpisz numer telefonu, na który salon ma oddzwonić, np. 600 100 200.';
  if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) zle.email = 'Popraw adres e-mail albo zostaw to pole puste.';
  if (!d.zgoda) zle.zgoda = 'Zaznacz zgodę na kontakt, bez niej salon nie może odpowiedzieć.';
  return zle;
}

const dane = () => ({
  imie: f.imie.value.trim(), telefon: f.telefon.value.trim(), email: f.email.value.trim(), miejscowosc: f.miejscowosc.value.trim(),
  termin: f.termin.value, wiadomosc: f.wiadomosc.value.trim(), zgoda: f.zgoda.checked,
});

function pokazBledy(zle) {
  for (const n of ['imie', 'telefon', 'email', 'zgoda']) {
    const i = f.elements[n], komunikat = zle[n] || '';
    $(n + '-blad').textContent = komunikat;
    if (komunikat) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
  }
  const ile = Object.keys(zle).length;
  $('leadBlad').hidden = !ile;
  $('leadBlad').textContent = ile ? `Popraw ${ile === 1 ? 'jedno pole' : ile + ' pola'} w formularzu.` : '';
}

/* Treść e-maila, gdy formularz nie jest jeszcze podłączony. */
function trescMaila(d, z) {
  const linie = [
    'Dzień dobry,', '', d.wiadomosc || 'proszę o kontakt w sprawie płytek.', '',
    `Imię: ${d.imie}`, `Telefon: ${d.telefon}`, d.email ? `E-mail: ${d.email}` : null, d.miejscowosc ? `Miejscowość: ${d.miejscowosc}` : null, `Termin remontu: ${d.termin}`,
  ];
  for (const x of [z.wiz, z.kalk]) if (x) linie.push('', x.tytul + ':', ...x.wiersze.map(([a, b]) => `${a}: ${b}`));
  return linie.filter((l) => l !== null).join('\n');
}

function koniec(id) {
  f.hidden = true;
  for (const x of ['dzieki', 'reczny']) $(x).hidden = x !== id;
  $(id).focus();
  $(id).scrollIntoView({ block: 'start' });
}

async function wyslij(e) {
  e.preventDefault();
  if (guzik.disabled) return;
  const d = dane(), zle = sprawdz(d);
  pokazBledy(zle);
  const pierwszy = Object.keys(zle)[0];
  if (pierwszy) return f.elements[pierwszy].focus();
  const z = zalaczniki();

  if (!USTAWIENIA.FORMULARZ_URL) {
    const tresc = trescMaila(d, z);
    $('mailto').href = `mailto:${MAIL}?subject=${encodeURIComponent('Zapytanie o płytki, ' + d.imie)}&body=${encodeURIComponent(tresc)}`;
    $('pobierzMini').hidden = !z.wiz?.mini;
    if (z.wiz?.mini) $('pobierzMini').href = z.wiz.mini;
    return koniec('reczny');
  }
  if (USTAWIENIA.TURNSTILE_SITEKEY && !token) { $('leadBlad').hidden = false; $('leadBlad').textContent = 'Poczekaj chwilę na sprawdzenie przeglądarki i wyślij ponownie.'; return; }

  guzik.disabled = true; guzik.textContent = 'Wysyłam';
  try {
    const r = await fetch(USTAWIENIA.FORMULARZ_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...d, www: f.www.value, turnstile: token || undefined, wizualizacja: z.wiz || undefined, kalkulator: z.kalk || undefined, strona: location.pathname }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw Object.assign(new Error('http ' + r.status), { kod: j.blad });
    zdarzenie('lead_submit', { wizualizacja: !!z.wiz, kalkulator: !!z.kalk });
    zapisz('wiz', null); zapisz('kalk', null);
    f.reset();
    koniec('dzieki');
  } catch (err) {
    $('leadBlad').hidden = false;
    $('leadBlad').textContent = err.kod === 'limit'
      ? `Z tego połączenia wysłano dziś już kilka zapytań. Zadzwoń: ${TEL}.`
      : err.kod === 'bot' ? 'Nie udało się potwierdzić, że nie jesteś robotem. Odśwież stronę i spróbuj ponownie.'
      : `Nie udało się wysłać. Sprawdź internet i spróbuj ponownie albo zadzwoń: ${TEL}.`;
  } finally {
    guzik.disabled = false; guzik.textContent = 'Wyślij zapytanie';
    if (tsId !== null) { token = ''; window.turnstile.reset(tsId); }
  }
}

zalaczniki();
f.addEventListener('submit', wyslij);
// po pierwszej próbie wysyłki komunikat przy polu znika, gdy klient je poprawi
f.addEventListener('input', (e) => { const n = e.target.name; if ($(n + '-blad')?.textContent && !sprawdz(dane())[n]) pokazBledy(sprawdz(dane())); });
f.addEventListener('change', (e) => { if (e.target.name === 'zgoda' && $('zgoda-blad').textContent) pokazBledy(sprawdz(dane())); });
for (const [id, rodzaj] of [['usunWiz', 'wiz'], ['usunKalk', 'kalk']]) $(id).addEventListener('click', () => { zapisz(rodzaj, null); zalaczniki(); $('zalaczniki-h').focus(); });
for (const b of document.querySelectorAll('[data-wroc]')) b.addEventListener('click', () => { $('dzieki').hidden = true; $('reczny').hidden = true; f.hidden = false; f.imie.focus(); });
if (USTAWIENIA.FORMULARZ_URL && USTAWIENIA.TURNSTILE_SITEKEY) {
  window.tsGotowe = () => { tsId = window.turnstile.render('#turnstile', { sitekey: USTAWIENIA.TURNSTILE_SITEKEY, language: 'pl', action: 'formularz', callback: (t) => { token = t; }, 'expired-callback': () => { token = ''; } }); };
  document.head.append(Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=tsGotowe&render=explicit', async: true }));
}
