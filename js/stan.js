/* Ostatnia wizualizacja: { mini, przed?, wiersze: [[etykieta, opis]] }; przed ma tylko generator ze zdjecia. Generatory ja zapisuja, formularz dolacza do zapytania.
   Trzymamy ja w sesji karty, bo generator wnetrz jest na osobnej stronie niz formularz. */
const KLUCZ = 'pawlak-wizualizacja';
const czytaj = () => { try { return JSON.parse(sessionStorage.getItem(KLUCZ)); } catch { return null; } };
export const stan = { wiz: czytaj() };
const sluchacze = new Set();
export const sledz = (f) => sluchacze.add(f);
export function zmienWiz(w) {
  stan.wiz = w;
  try { sessionStorage.setItem(KLUCZ, JSON.stringify(w)); } catch { /* tryb prywatny */ }
  for (const f of sluchacze) f();
}
