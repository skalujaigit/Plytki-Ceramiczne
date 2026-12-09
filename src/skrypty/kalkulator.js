/* Ile plytek kupic. Czyste funkcje bez DOM, zeby dalo sie je testowac w Node. */
const r2 = (x) => Math.round(x * 100) / 100;

export const DOMYSLNE = { dl: 3, sz: 2.2, wy: 2.5, drzwi: 1, okno: 0.6, wanna: 0 };
export const LIMITY = { dl: [0.8, 12], sz: [0.8, 12], wy: [0.3, 4], drzwi: [0, 4], okno: [0, 10], wanna: [0, 6] };
export const DRZWI_M2 = 1.8; // 0,9 x 2,0 m

export function naprawWymiary(w) {
  const o = {};
  for (const k in LIMITY) {
    const v = typeof w[k] === 'number' ? w[k] : parseFloat(String(w[k] ?? '').replace(',', '.'));
    o[k] = Number.isFinite(v) ? Math.min(LIMITY[k][1], Math.max(LIMITY[k][0], v)) : DOMYSLNE[k];
  }
  o.drzwi = Math.round(o.drzwi);
  return o;
}

/* Akcent to jedna dluzsza sciana (dl x wy), reszta to "sciany". Drzwi i okno odejmujemy od reszty scian. */
export function powierzchnie(w) {
  return {
    podloga: r2(Math.max(0, w.dl * w.sz - w.wanna)),
    akcent: r2(w.dl * w.wy),
    sciany: r2(Math.max(0, (w.dl + 2 * w.sz) * w.wy - w.drzwi * DRZWI_M2 - w.okno)),
  };
}

/* Zuzycie fugi w kg/m2: (A+B)/(A*B) * glebokosc * szerokosc * 1,6 (wymiary w mm). */
export const fugaKg = (f, szer) => ((f.a + f.b) * 10) / (f.a * 10 * f.b * 10) * f.grubosc * szer * 1.6;

export function policz(K, ustaw, wym) {
  const m2 = powierzchnie(wym), wiersze = [], paczki = new Map();
  let klej = 0, fuga = 0;
  for (const s of ['podloga', 'sciany', 'akcent']) {
    const c = ustaw[s], f = K.formaty[c.format], zapas = K.uklady[c.uklad].zapas, zZapasem = m2[s] * (1 + zapas);
    wiersze.push({ s, m2: m2[s], zapas, razem: r2(zZapasem) });
    for (const id of c.druga ? [c.plytka, c.druga] : [c.plytka]) {
      const k = [id, c.format, c.wyk].join('.');
      const p = paczki.get(k) || { id, format: c.format, wyk: c.wyk, m2: 0, wPaczce: f.paczka };
      p.m2 += c.druga ? zZapasem / 2 : zZapasem;
      paczki.set(k, p);
    }
    klej += m2[s] * f.klej;
    fuga += m2[s] * fugaKg(f, c.szer) * 1.1;
  }
  const zakup = [...paczki.values()].filter((p) => p.m2 > 0).map((p) => ({ ...p, m2: r2(p.m2), paczki: Math.ceil(p.m2 / p.wPaczce - 1e-6) }));
  return { wiersze, zakup, suma: r2(m2.podloga + m2.sciany + m2.akcent), klej: Math.ceil(klej), worki: Math.ceil(klej / 25), fuga: Math.max(1, Math.ceil(fuga)) };
}
