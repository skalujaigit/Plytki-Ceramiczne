/* Co klient dołącza do zapytania: ostatnia wizualizacja { mini, wiersze, tytul } i ostatni wynik kalkulatora { wiersze, tytul }.
   Trzymamy to w sesji karty (jak w demie), bo generatory i formularz są na osobnych stronach. */
export const KLUCZE = { wiz: 'pawlak-wizualizacja', kalk: 'pawlak-kalkulator' };

export function czytaj(rodzaj) {
  try { return JSON.parse(sessionStorage.getItem(KLUCZE[rodzaj])); } catch { return null; }
}
export function zapisz(rodzaj, wartosc) {
  try {
    if (wartosc) sessionStorage.setItem(KLUCZE[rodzaj], JSON.stringify(wartosc));
    else sessionStorage.removeItem(KLUCZE[rodzaj]);
    return true;
  } catch { return false; /* tryb prywatny albo brak miejsca */ }
}
