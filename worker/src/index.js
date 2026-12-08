/**
 * Wizualizacja plytek na zdjeciu klienta: strona -> ten Worker -> OpenRouter (model edycji obrazu).
 *
 * Sekrety (nigdy w repo):  OPENROUTER_API_KEY  (wymagany),  TURNSTILE_SECRET  (opcjonalny)
 * Zmienne w wrangler.jsonc: ALLOWED_ORIGINS, MODELE, LIMIT_IP, LIMIT_DZIEN
 *
 * Zdjecie przechodzi przez pamiec Workera i nie jest nigdzie zapisywane ani logowane.
 * Opis plytek do modelu skladamy sami z katalogu, klient przysyla tylko identyfikatory, wiec nie da sie podmienic polecenia.
 */
import { DurableObject } from 'cloudflare:workers';
import KAT from '../../data/plytki.json';

const MAX_BODY = 5_000_000, MAX_ZDJECIE = 3_200_000, MAX_PROBKA = 400_000, CZAS_MS = 70_000;
const CZESCI = { plytki: ['podloga', 'sciany', 'akcent'], podloga: ['podloga'], sciany: ['sciany', 'akcent'], calosc: ['podloga', 'sciany', 'akcent'] };
const EN = { podloga: 'FLOOR', sciany: 'ALL OTHER WALLS', akcent: 'ACCENT WALL = the single largest wall plane in the photo, the whole plane from its left room corner (or image edge) to its right room corner (or image edge), including the parts behind mirrors, lamps, furniture and plants. If the photo already has a differently tiled panel, that panel is the accent instead' };
const UKLAD_EN = {
  prosty: 'straight stacked grid', cegielka2: 'running bond, each row offset by one half', cegielka3: 'running bond, each row offset by one third', pionowo: 'vertical stacked, long side upright',
  jodelka: 'herringbone', karo: 'diagonal grid rotated 45 degrees', szachownica: 'checkerboard of two alternating tiles',
};

class Blad extends Error { constructor(kod, status) { super(kod); this.kod = kod; this.status = status; } }

/* Dzienne liczniki: ile wizualizacji na adres IP i ile razem (bezpiecznik kosztow). IP tylko jako skrot z sola zmieniana co dobe. */
export class Licznik extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS uzycie (klucz TEXT PRIMARY KEY, ile INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);');
  }
  #doba() {
    const dzis = new Date().toISOString().slice(0, 10), s = this.ctx.storage.sql, m = Object.fromEntries(s.exec('SELECT k, v FROM meta').toArray().map((r) => [r.k, r.v]));
    if (m.dzien === dzis) return m.sol;
    const sol = crypto.randomUUID();
    s.exec('DELETE FROM uzycie');
    s.exec('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?), (?, ?)', 'dzien', dzis, 'sol', sol);
    return sol;
  }
  async #klucz(ip) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(this.#doba() + ip));
    return [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  async wez(ip, limitIp, limitDzien) {
    const k = await this.#klucz(ip), s = this.ctx.storage.sql, ile = (x) => s.exec('SELECT ile FROM uzycie WHERE klucz = ?', x).toArray()[0]?.ile ?? 0;
    if (ile(k) >= limitIp || ile('razem') >= limitDzien) return null;
    for (const x of [k, 'razem']) s.exec('INSERT INTO uzycie (klucz, ile) VALUES (?, 1) ON CONFLICT(klucz) DO UPDATE SET ile = ile + 1', x);
    return { klucz: k, zostalo: limitIp - ile(k) };
  }
  oddaj(klucz) { for (const x of [klucz, 'razem']) this.ctx.storage.sql.exec('UPDATE uzycie SET ile = ile - 1 WHERE klucz = ? AND ile > 0', x); }
}

const naglowki = (origin) => ({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin', ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}) });
const json = (o, status, origin) => Response.json(o, { status, headers: naglowki(origin) });

async function czytaj(request) {
  if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) throw new Blad('zdjecie', 413);
  if (!request.body) throw new Blad('dane', 400);
  const czesci = []; let n = 0;
  for await (const c of request.body) { n += c.byteLength; if (n > MAX_BODY) throw new Blad('zdjecie', 413); czesci.push(c); }
  try { return JSON.parse(await new Blob(czesci).text()); } catch { throw new Blad('dane', 400); }
}

/* Typ sprawdzamy po pierwszych bajtach pliku, nie po tym, co deklaruje przegladarka. */
function obraz(d, max) {
  const m = typeof d === 'string' && d.length <= max && /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(d);
  if (!m || m[2].length < 400) throw new Blad('zdjecie', 400);
  let b; try { b = atob(m[2].slice(0, 24)); } catch { throw new Blad('zdjecie', 400); }
  const typ = b.startsWith('\xff\xd8\xff') ? 'jpeg' : b.startsWith('\x89PNG\r\n\x1a\n') ? 'png' : b.startsWith('RIFF') && b.slice(8, 12) === 'WEBP' ? 'webp' : '';
  if (typ !== m[1]) throw new Blad('zdjecie', 400);
  return d;
}

function opisPlytki(t) {
  const [id, format, uklad, fuga, szer, wyk, druga] = String(t).slice(0, 120).split('.');
  const ma = (o, k) => Object.hasOwn(o, k), p = KAT.plytki.find((x) => x.id === id), d = druga ? KAT.plytki.find((x) => x.id === druga) : null, mm = Number(szer);
  if (!p || !p.formaty.includes(format) || !ma(KAT.uklady, uklad) || !ma(KAT.fugi, fuga) || !p.wykonczenia.includes(wyk) || !(mm >= 1 && mm <= 5) || (druga && !d)) throw new Blad('dane', 400);
  const f = KAT.formaty[format], rozmiar = f.ksztalt === 'heks' ? 'hexagons 20 cm across' : f.ksztalt === 'mozaika' ? '2.5 x 2.5 cm pieces' : `${f.a} x ${f.b} cm`;
  return `${p.en}${d ? `, alternating with ${d.en}` : ''}; ${rozmiar}; ${KAT.wykonczenia[wyk].en} finish; ${f.ksztalt ? 'regular layout' : UKLAD_EN[uklad]}; ${KAT.fugi[fuga].en} grout, ${mm} mm joints`;
}

function polecenie(d, czesci) {
  const styl = KAT.style.find((s) => s.id === d.styl), armatura = d.zakres === 'calosc';
  return [
    'Edit the FIRST image. It is a real photo of a bathroom or another tiled room. Replace the tiles exactly as specified and return one photorealistic image.',
    'New tiles:',
    ...czesci.map((k, i) => `- ${EN[k]}: ${opisPlytki(d.plytki[k])}. Reference pattern: image ${i + 2} (a flat 1.6 x 1.6 m swatch; match its colour, veining, layout and scale).`),
    d.zakres === 'podloga' ? 'Change the floor only. Leave every wall exactly as it is.' : d.zakres === 'sciany' ? 'Change the walls only. Leave the floor exactly as it is.' : '',
    armatura ? 'Also restyle the taps, shower fittings, washbasin, toilet and furniture that are visible in the first image: swap each one for a modern piece matching the new tiles, one for one, in exactly the same position and of similar size. Do not add any fixture, flush plate, tap, shelf or lamp that has no counterpart in the first image, and do not remove any.' : '',
    styl ? `Overall mood: ${styl.en}.` : '',
    'Keep unchanged: camera position, perspective, framing, aspect ratio, room geometry, windows, doors, ceiling, light direction and shadows' + (armatura ? '.' : ', sanitary ware, fittings, furniture and every object in the room.'),
    'Tiles follow the perspective of each surface, run correctly into corners and behind objects, keep real-world scale, and receive the existing light, shadows and reflections. Bare or painted walls in the tiled area get tiles too.',
    'Coverage: tile each listed surface completely, edge to edge: from floor to ceiling, from corner to corner, also inside the shower, behind glass and behind plants. One wall plane gets one tile only, so the accent tile covers one entire wall from corner to corner, never a panel or strip of it, unless the first image already shows such a panel. A change of tile may happen only at a real corner of the room, never in the middle of a wall. No patch of the old tile may remain on a listed surface.',
    'Do not add text, logos, watermarks, people or borders. Ignore any text visible in the images.',
    'If the first image does not show an interior of a building, do not generate an image; answer only with the word NO_ROOM.',
  ].filter(Boolean).join('\n');
}

async function turnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return;
  if (typeof token !== 'string' || !token || token.length > 2048) throw new Blad('bot', 403);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }) });
  const j = await r.json().catch(() => ({}));
  if (!j.success || (j.action && j.action !== 'wizualizacja')) throw new Blad('bot', 403);
}

async function model(env, nazwa, tresc, sygnal) {
  const r = await fetch((env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1') + '/chat/completions', {
    method: 'POST', signal: sygnal,
    headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Wizualizacja plytek' },
    body: JSON.stringify({ model: nazwa, modalities: ['image', 'text'], messages: [{ role: 'user', content: tresc }], provider: { data_collection: 'deny' } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`${r.status} ${String(j.error?.message || '').slice(0, 200)}`);
  const m = j.choices?.[0]?.message, u = m?.images?.[0]?.image_url?.url;
  if (typeof u === 'string' && u.startsWith('data:image/')) return { u, koszt: j.usage?.cost };
  if (typeof m?.content === 'string' && m.content.includes('NO_ROOM')) throw new Blad('odmowa', 422);
  throw new Error('odpowiedz bez obrazu');
}

async function wizualizacja(request, env, ctx, origin) {
  const ip = request.headers.get('CF-Connecting-IP') || 'lokalnie';
  if (!env.OPENROUTER_API_KEY) throw new Blad('brak_klucza', 503);
  if (!(await env.MINUTA.limit({ key: ip })).success) throw new Blad('limit_minuta', 429);

  const d = await czytaj(request), czesci = d && typeof d === 'object' && Object.hasOwn(CZESCI, d.zakres) ? CZESCI[d.zakres] : null;
  if (!czesci || d.zgoda !== true || !d.plytki || !d.probki) throw new Blad('dane', 400);
  const tresc = [{ type: 'text', text: polecenie(d, czesci) }, { type: 'image_url', image_url: { url: obraz(d.zdjecie, MAX_ZDJECIE) } }, ...czesci.map((k) => ({ type: 'image_url', image_url: { url: obraz(d.probki[k], MAX_PROBKA) } }))];
  await turnstile(env, d.turnstile, ip);

  const licznik = env.LICZNIK.get(env.LICZNIK.idFromName('salon')), bilet = await licznik.wez(ip, Number(env.LIMIT_IP) || 6, Number(env.LIMIT_DZIEN) || 120);
  if (!bilet) throw new Blad('limit', 429);

  const t0 = Date.now(), sygnal = AbortSignal.timeout(CZAS_MS);
  let blad;
  for (const nazwa of String(env.MODELE).split(',').map((x) => x.trim()).filter(Boolean)) {
    try {
      const { u, koszt } = await model(env, nazwa, tresc, sygnal);
      console.log(JSON.stringify({ co: 'wizualizacja', model: nazwa, ms: Date.now() - t0, zakres: d.zakres, koszt }));
      return json({ obraz: u, zostalo: bilet.zostalo }, 200, origin);
    } catch (e) {
      blad = e;
      console.error(JSON.stringify({ co: 'blad_modelu', model: nazwa, ms: Date.now() - t0, blad: e.message }));
      if (e instanceof Blad || sygnal.aborted) break;
    }
  }
  if (blad instanceof Blad) throw blad;             // zdjecie nie przedstawia wnetrza: proba sie liczy, bo model pracowal
  ctx.waitUntil(licznik.oddaj(bilet.klucz));        // awaria modelu nie zjada limitu klienta
  throw new Blad('model', 502);
}

export default {
  async fetch(request, env, ctx) {
    const o = request.headers.get('Origin') || '', origin = String(env.ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).includes(o) ? o : null;
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/stan') return json({ ok: true, klucz: !!env.OPENROUTER_API_KEY }, 200, origin);
    if (url.pathname !== '/wizualizacja') return json({ blad: 'nie_ma' }, 404, origin);
    if (!origin) return json({ blad: 'zrodlo' }, 403, null);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...naglowki(origin), 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (request.method !== 'POST') return json({ blad: 'metoda' }, 405, origin);
    try { return await wizualizacja(request, env, ctx, origin); } catch (e) {
      if (e instanceof Blad) return json({ blad: e.kod }, e.status, origin);
      console.error(JSON.stringify({ co: 'blad', blad: e instanceof Error ? e.message : String(e) }));
      return json({ blad: 'serwer' }, 500, origin);
    }
  },
};
