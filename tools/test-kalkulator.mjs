// node tools/test-kalkulator.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { policz, powierzchnie, naprawWymiary, DOMYSLNE, fugaKg } from '../js/kalkulator.js';

const K = JSON.parse(fs.readFileSync(new URL('../data/plytki.json', import.meta.url)));
const c = (plytka, format, uklad, druga) => ({ plytka, format, uklad, fuga: 'szara', szer: 2, wyk: 'mat', ...(druga && { druga }) });

// 3 x 2,2 x 2,5 m, jedne drzwi 1,8 m2, okno 0,6 m2
assert.deepEqual(powierzchnie(DOMYSLNE), { podloga: 6.6, akcent: 7.5, sciany: 16.1 });

// zapas: 10% zwykle, 15% jodelka i karo
for (const [id, u] of Object.entries(K.uklady)) assert.equal(u.zapas, /jodelka|karo/.test(id) ? 0.15 : 0.1, id);

// ta sama plytka na wszystkich powierzchniach sumuje sie w jedna pozycje, paczki w gore
const j = c('marmur-bialy', '60x120', 'prosty'), w = policz(K, { podloga: j, sciany: j, akcent: j }, DOMYSLNE);
assert.equal(w.zakup.length, 1);
assert.equal(w.suma, 30.2);
assert.equal(w.zakup[0].paczki, Math.ceil(30.2 * 1.1 / K.formaty['60x120'].paczka));

// szachownica dzieli metry po polowie na dwie plytki
const s = policz(K, { podloga: c('beton-jasny', '60x60', 'szachownica', 'beton-grafit'), sciany: j, akcent: j }, DOMYSLNE);
assert.equal(s.zakup.filter((z) => z.m2 === 3.63).length, 2);

// przecinek, smieci i wartosci spoza zakresu
const n = naprawWymiary({ dl: '3,5', sz: 'abc', wy: 99, drzwi: 1.4, okno: -5 });
assert.deepEqual([n.dl, n.sz, n.wy, n.drzwi, n.okno], [3.5, 2.2, 4, 1, 0]);
assert.equal(powierzchnie({ ...DOMYSLNE, wanna: 6, dl: 0.8, sz: 0.8 }).podloga, 0);

// fuga wedlug wzoru producentow: 60x60 cm, 10 mm, 2 mm = ok. 0,11 kg/m2
assert.ok(Math.abs(fugaKg({ a: 60, b: 60, grubosc: 10 }, 2) - 0.107) < 0.002);
console.log('kalkulator: OK');
