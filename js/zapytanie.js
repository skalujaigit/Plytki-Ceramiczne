/* Zapytanie do salonu: formularz z dolaczona wizualizacja i lista plytek. */
import { stan, sledz } from './stan.js?v=089f9448';
import { USTAWIENIA, zdarzenie } from './ustawienia.js?v=089f9448';

const $ = (id) => document.getElementById(id);
const pole = (t, txt) => Object.assign(document.createElement(t), { textContent: txt });

function podsumuj() {
  $('zestawienie').replaceChildren(...(stan.wiz?.wiersze || []).map(([a, b]) => { const d = document.createElement('div'); d.append(pole('dt', a), pole('dd', b)); return d; }));
  const przed = stan.wiz?.przed;
  $('miniatury').hidden = !stan.wiz; $('bezWiz').hidden = !!stan.wiz;
  $('figPrzed').hidden = !przed; $('miniatury').classList.toggle('para', !!przed);
  if (przed) $('miniPrzed').src = przed;
  $('doGeneratora').textContent = stan.wiz ? 'Zmień wizualizację' : 'Zrób wizualizację';
  if (stan.wiz) $('miniatura').src = stan.wiz.mini;
}

const CZYSTY_TEL = (t) => t.replace(/[\s().-]/g, '').replace(/^(\+|00)48/, '');
function sprawdz(f) {
  const zle = [];
  if (f.imie.value.trim().length < 2) zle.push([f.imie, 'Wpisz imię.']);
  if (!/^(\+?\d{9,14})$/.test(CZYSTY_TEL(f.telefon.value))) zle.push([f.telefon, 'Wpisz numer telefonu, na który salon ma oddzwonić.']);
  if (f.email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim())) zle.push([f.email, 'Popraw adres e-mail albo zostaw to pole puste.']);
  if (!f.zgoda.checked) zle.push([f.zgoda, 'Zaznacz zgodę na kontakt.']);
  for (const i of [f.imie, f.telefon, f.email, f.zgoda]) i.toggleAttribute('aria-invalid', false);
  for (const [i] of zle) i.setAttribute('aria-invalid', 'true');
  return zle;
}

export function start() {
  podsumuj();
  sledz(podsumuj);
  const f = $('lead'), b = $('leadBlad'), guzik = $('leadWyslij');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const zle = sprawdz(f);
    b.hidden = !zle.length; b.textContent = zle.map((z) => z[1]).join(' ');
    if (zle.length) return zle[0][0].focus();
    if (guzik.disabled) return;
    guzik.disabled = true; guzik.textContent = 'Wysyłam';
    const dane = {
      imie: f.imie.value.trim(), telefon: f.telefon.value.trim(), email: f.email.value.trim(), miejscowosc: f.miejscowosc.value.trim(), termin: f.termin.value, wiadomosc: f.wiadomosc.value.trim(), zgoda: true,
      plytki: (stan.wiz?.wiersze || []).map(([a, c]) => `${a}: ${c}`).join('\n'), miniatura: stan.wiz?.mini || '', zdjecie_przed: stan.wiz?.przed || '', zrodlo: 'demo-generator', wyslano: new Date().toISOString(),
    };
    try {
      // puste pole "www" wypelniaja tylko boty
      if (USTAWIENIA.WEBHOOK_URL && !f.www.value) {
        const r = await fetch(USTAWIENIA.WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dane) });
        if (!r.ok) throw new Error('http ' + r.status);
      }
      zdarzenie('lead_submit', { wizualizacja: !!stan.wiz });
      $('demoInfo').hidden = !!USTAWIENIA.WEBHOOK_URL;
      f.hidden = true; $('dzieki').hidden = false; $('dzieki').focus(); $('dzieki').scrollIntoView({ block: 'center' });
      f.reset();
    } catch {
      b.hidden = false; b.textContent = `Nie udało się wysłać. Spróbuj ponownie albo zadzwoń: ${USTAWIENIA.SALON.tel}.`;
    } finally { guzik.disabled = false; guzik.textContent = 'Wyślij zapytanie do salonu'; }
  });
  $('jeszczeRaz').addEventListener('click', () => { $('dzieki').hidden = true; f.hidden = false; f.imie.focus(); });
}
