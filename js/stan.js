/* Ostatnia wizualizacja: { mini, wiersze: [[etykieta, opis]] }. Generator ja zapisuje, formularz dolacza do zapytania. */
export const stan = { wiz: null };
const sluchacze = new Set();
export const sledz = (f) => sluchacze.add(f);
export function zmienWiz(w) { stan.wiz = w; for (const f of sluchacze) f(); }
