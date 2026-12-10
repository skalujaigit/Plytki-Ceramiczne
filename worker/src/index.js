/**
 * strona -> ten Worker -> OpenRouter (model obrazu).
 *   POST /wizualizacja  plytki na zdjeciu klienta (index.html)
 *   POST /studio        cale wnetrza od zera, seria kadrow (wnetrza.html)
 *
 * Sekrety (nigdy w repo):  OPENROUTER_API_KEY  (wymagany),  TURNSTILE_SECRET  (opcjonalny)
 * Zmienne w wrangler.jsonc: ALLOWED_ORIGINS, MODELE, LIMIT_IP, LIMIT_DZIEN
 *
 * Zdjecie przechodzi przez pamiec Workera i nie jest nigdzie zapisywane ani logowane.
 * Opis plytek do modelu skladamy sami z katalogu, klient przysyla tylko identyfikatory, wiec nie da sie podmienic polecenia.
 */
import { DurableObject } from 'cloudflare:workers';
import KAT from '../../data/plytki.json';
import STU from '../../data/studio.json';

const MAX_BODY = 5_000_000, MAX_ZDJECIE = 3_200_000, MAX_PROBKA = 400_000, CZAS_MS = 110_000;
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
    'Keep unchanged: camera position, perspective, framing, aspect ratio, room geometry, windows, doors, ceiling' + (armatura ? '.' : ', sanitary ware, fittings, furniture and every object in the room.'),
    'Tiles follow the perspective of each surface, run correctly into corners and behind objects, keep real-world scale, and receive the existing light, shadows and reflections. Bare or painted walls in the tiled area get tiles too.',
    'Photographic finish: the result must be impossible to tell apart from an ordinary photo of this room. If the first image is a real photo, keep its photographic character exactly: the same camera, lens, sharpness, noise, white balance, exposure and colour cast. The new tiles look photographed by that same camera in that same moment, with the same grain and the same slight softness as the rest of the picture. Do not beautify, sharpen, saturate, smooth or relight the photo.',
    'If the first image is a computer render, keep every object and the geometry exactly, but turn it into a real photograph taken by a real-estate photographer: full-frame camera, wide lens at f/8, ISO 400, tripod, verticals straight. True-to-life, slightly muted colours and neutral white balance; the window is the brightest thing in the picture and the view outside is slightly overexposed; honest shadows, slightly darker corners, soft contact shadows under every fixture; fine natural sensor grain and slight vignetting; everything sharp from front to back.',
    'Light: keep every light source of the first image in the same place, direction and colour. The new tiles take that existing light exactly like the old surfaces did: the same highlights, shadows and reflections fall on them. No added sunbeams, light rays, glow, bloom or HDR look.',
    'Tile realism: fine surface texture with slight tone variation from tile to tile, real grout joints with a little depth, thin silicone seams in inside corners and along the bathtub, shower tray or worktop. A polished tile reflects the room softly and slightly broken, a matt tile does not reflect at all. No waxy, plastic or glossy-everywhere surfaces.',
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

/* ---------- studio: wnetrza od zera ---------- */
const z = (lista, id) => { const x = lista.find((e) => e.id === id); if (!x) throw new Blad('dane', 400); return x; };
const FOTO = [
  'Photo: a real photograph of a real, finished home in Poland, taken by a professional real-estate photographer for a listing. Full-frame camera, 20 to 24 mm lens, f/8, ISO 400, tripod at chest height, verticals corrected. It is a photo of a real room, never a 3D visualisation or a render.',
  'Light and exposure: only the light that is really in the room. Daylight from the window is the brightest thing in the picture and the view outside is slightly overexposed; the room is exposed for the interior, with honest shadows, slightly darker corners, soft contact shadows under every object and a little light bounced from the tiles. Colours are true to life and a little muted, white balance neutral, warmer only close to lamps. No glow, no bloom, no light rays, no HDR look, no colour grading.',
  'Camera traces: fine natural sensor grain, slight vignetting, everything in a room view sharp from front to back.',
  'Materials as they really are: tiles with fine surface texture and slight tone variation from tile to tile; straight grout joints with a little depth; thin silicone seams where tiles meet a bathtub, shower tray or worktop; a polished tile mirrors the room softly and slightly broken, a matt tile does not reflect; brushed metal, real wood grain, woven fabrics with natural creases, clear glass with faint reflections and a few water marks near the floor.',
  'Real life: plain white light switches and sockets where they would be, a small ventilation grille in a bathroom or toilet, a towel radiator in a bathroom. Lived-in and tidy, styled lightly like a real home: a creased hand towel, a soap dispenser, at most one plant. Not symmetrical and not a showroom set: no dried pampas grass, no rows of vases, candles or decorative bottles.',
  'Mirrors show the opposite side of this same room, optically correct and with the same tiles.',
  'Plausible building details: every fixture is complete, correctly mounted and usable, a flush plate only directly above a toilet, taps belong to a basin, bathtub, shower or sink, doors can open, vertical lines are vertical.',
  'No people, no text, no letters, no logos, no watermark, no frame, no collage. Bottles, books and fittings are plain and unbranded, without labels. Shower glass is clear and colourless.',
].join('\n');

/* Co musi zostac takie samo w kolejnym kadrze. Spis jest zrodlem prawdy, obraz 1 pokazuje wyglad. */
const STALE = (spis) => [
  'It is the same room as in image 1, photographed a few minutes later in the same light: same layout, same window and view, same tiles on the same surfaces.',
  spis ? `Complete inventory of this room, written from image 1. It is fixed: every item keeps its place on the same wall, its count, shape, size, material and colour. Every item that falls inside the new frame is in the picture, including small ones like shelves, towels, plants and bottles; each appears exactly as many times as listed.\n${spis}` : 'Every object of image 1 keeps its place, count, shape, size, material and colour; each appears exactly as many times as in image 1, and every object that falls inside the new frame is in the picture, including small ones like shelves, towels and plants.',
  'Where a description here differs from image 1, image 1 is right. The parts of the room that image 1 does not show are calm tiled wall and floor surfaces with at most a towel or a plant.',
].join('\n');

/* Skad biora sie plytki: styl z katalogu albo zdjecia plytek wgrane przez salon (wtedy klient podaje tylko format). */
function plytkiStudia(d, pom) {
  const opisy = [], obrazy = [], dodaj = (gdzie, opis_, url) => { obrazy.push(obraz(url, MAX_PROBKA)); opisy.push({ gdzie, opis: opis_ }); };
  if (d.wlasne) {
    if (d.zgoda !== true) throw new Blad('dane', 400);
    for (const [k, gdzie] of [['sciany', 'TILED WALLS'], ['podloga', 'FLOOR']]) {
      const w = d.wlasne[k]; if (!w) continue;
      const f = Object.hasOwn(KAT.formaty, w.format) ? KAT.formaty[w.format] : null;
      if (!f || f.ksztalt) throw new Blad('dane', 400);
      dodaj(gdzie, `the exact tile shown in the reference photo (copy its colour, veining, surface and gloss faithfully); each tile is ${f.a} x ${f.b} cm`, w.zdjecie);
    }
    if (!obrazy.length) throw new Blad('dane', 400);
    return { opisy, obrazy, nastroj: obrazy.length === 1 ? 'the surface without a reference gets a calm plain tile that goes well with it; furniture matches the tiles' : 'furniture, metal finish and textiles match the tiles' };
  }
  const s = z(KAT.style, d.styl);
  for (const [k, gdzie] of [['podloga', 'FLOOR'], ['sciany', 'TILED WALLS'], ['akcent', `ACCENT (${pom.akcent}, the whole surface)`]]) dodaj(gdzie, opisPlytki(s[k]), d.probki?.[k]);
  return { opisy, obrazy, nastroj: s.en.replaceAll('bathroom', 'interior') };
}

function polecenieStudia(d, spis) {
  const pom = z(STU.pomieszczenia, d.pomieszczenie), wid = z(STU.widoki, d.widok), sw = z(STU.swiatla, d.swiatlo), uj = d.ujecie === 'wariant' ? null : z(STU.ujecia, d.ujecie), pl = plytkiStudia(d, pom);
  const pierwsze = uj?.id === 'ogolne', n = pierwsze ? 1 : 2;
  const plytki_ = pl.opisy.map((o, i) => `- ${o.gdzie}: ${o.opis}. Reference: image ${i + n}.`).join('\n');
  const okno = wid.en ? (pom.id === 'taras' ? `Around the terrace: ${wid.en}.` : `A window with a clean modern frame is visible in the room. Through it: ${wid.en}, in natural depth, slightly brighter than the interior, matching the time of day.`) : 'There is no window; the light comes from lamps inside the room.';
  const swiatlo = `Time and light: ${wid.en ? sw.en : 'balanced warm interior lighting from recessed spots and LED strips, with real light cones and soft shadows'}.`;
  const kadr = {
    ogolne: 'Camera: the main view of the whole room from a corner at eye level, showing floor, tiled walls and the accent surface.',
    lustro: pom.lustro ? 'NEW CAMERA: the photographer walked up to the wall with the mirror and stands about 1.3 m from it, facing it almost straight on. The whole mirror is in the middle of the picture and takes about a third of it, with the furniture below it seen from the front. Only this wall and a little of the neighbouring one are in the frame; the rest of the room is seen only as the reflection in the mirror.' : 'NEW CAMERA: the photographer walked about two metres further into the room and turned about 40 degrees to the right, still at eye level with a 35 mm lens. The picture shows the right-hand part of image 1 closer and from this new angle; things from the far left of image 1 are now outside the frame. The window stays on the same wall as in image 1.',
    gora: 'NEW CAMERA: mounted on the ceiling above the middle of the room and pointing almost straight down, about 75 degrees, with a wide 18 mm lens. The floor and its tile pattern fill more than half of the picture, the furniture and fixtures are seen from above, the walls only run in from the edges. No ceiling and no horizon are visible. Windows stay at the very edge of the picture or outside it: seen from this height a window shows only its sill, frame and bright daylight, never a straight-on view of the street or garden.',
    detal: `NEW CAMERA: a close-up with a 50 mm lens at f/2.8 of ${pom.detal}. It shows only things that stand exactly there in the inventory, nothing new. The surface of the tile and the grout joint are razor sharp, the background is softly blurred.`,
  };
  const tekst = uj
    ? [pierwsze ? `Create one photorealistic image of ${pom.en}.` : `Image 1 is a photo of ${pom.en}. It only documents how the room looks. Do NOT edit it and do NOT return it: take a completely new photo in the same room from a different place. A picture with the same composition as image 1 is a failure.`,
      kadr[uj.id], pierwsze ? '' : STALE(spis), `Tiles (flat reference swatches follow, style swatches show 1.6 x 1.6 m; match colour, veining, layout and real-world scale):\n${plytki_}`, `Mood: ${pl.nastroj}.`, okno, swiatlo, 'Styling: lightly lived-in, like a real home a week after moving in: a few everyday things where they belong (towels, a soap dispenser, a book, a cushion), at most one plant; tidy, not staged.', FOTO]
    : [`Image 1 is a photo of ${pom.en}. Show the SAME room from exactly the same camera position in a different colour version. Keep the layout, perspective, window, view and light.`, STALE(spis), `Replace all tiles, each surface completely:\n${plytki_}`, `Adapt furniture fronts, metal finish and textiles to the new tiles, piece by piece, in the same positions. Mood: ${pl.nastroj}.`, FOTO];
  return { tekst: tekst.filter(Boolean).join('\n'), obrazy: [...(pierwsze ? [] : [obraz(d.wzorzec, MAX_ZDJECIE)]), ...pl.obrazy] };
}

/* Spis przedmiotow z pierwszego kadru. Model obrazu dostaje go przy kazdym kolejnym kadrze, wiec wszystkie kadry opieraja sie na tej samej liscie.
   Spis wraca do przegladarki z podpisem HMAC (klucz wyprowadzony z sekretu), zeby klient nie mogl podmienic tresci polecenia. */
const SPIS = 'You are documenting a room for a photographer who will shoot it again from other angles. Look at this interior photo and write a complete inventory in English, plain text, at most 230 words. Start with one line on the room shape and approximate size. Then list every item grouped by where it is, as seen from this camera: LEFT WALL, BACK WALL, RIGHT WALL, FLOOR, CEILING, WINDOW. For each item give the count, what it is, colour and material, approximate size and its exact position (height, what it stands next to). Include small things: shelves, niches, towels and towel rails, plants, bottles, candles, lamps and LED strips, mirrors, radiators, toilet roll holders, flush plates, baskets, rugs. Also say which surfaces are tiled with which tile. Facts only, no opinions.';
async function podpis(env, tekst) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('spis:' + env.OPENROUTER_API_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return { k, s: async () => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(tekst))))) };
}
async function sprawdzSpis(env, d) {
  if (typeof d.spis !== 'string' || typeof d.podpis !== 'string' || d.spis.length > 3000 || d.podpis.length > 100) return null;
  let sig; try { sig = Uint8Array.from(atob(d.podpis), (c) => c.charCodeAt(0)); } catch { return null; }
  const { k } = await podpis(env, d.spis);
  return (await crypto.subtle.verify('HMAC', k, sig, new TextEncoder().encode(d.spis))) ? d.spis : null;
}
async function spisz(env, url, sygnal) {
  const t0 = Date.now();
  try {
    const r = await fetch((env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1') + '/chat/completions', {
      method: 'POST', signal: AbortSignal.any([sygnal, AbortSignal.timeout(30_000)]),
      headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Wizualizacja plytek' },
      body: JSON.stringify({ model: env.MODEL_SPISU || 'google/gemini-3.5-flash', messages: [{ role: 'user', content: [{ type: 'text', text: SPIS }, foto(url)] }], provider: { data_collection: 'deny' } }),
    });
    const j = await r.json().catch(() => ({})), t = j.choices?.[0]?.message?.content;
    if (!r.ok || typeof t !== 'string' || t.length < 80) throw new Error(`${r.status} ${String(j.error?.message || '').slice(0, 150)}`);
    console.log(JSON.stringify({ co: 'spis', ms: Date.now() - t0, koszt: j.usage?.cost, dl: t.length }));
    return t.slice(0, 3000);
  } catch (e) { console.error(JSON.stringify({ co: 'blad_spisu', ms: Date.now() - t0, blad: e.message })); return null; }
}

async function model(env, nazwa, tresc, sygnal, kadr) {
  const r = await fetch((env.OPENROUTER_BASE || 'https://openrouter.ai/api/v1') + '/chat/completions', {
    method: 'POST', signal: sygnal,
    headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'Wizualizacja plytek' },
    body: JSON.stringify({ model: nazwa, modalities: ['image', 'text'], messages: [{ role: 'user', content: tresc }], provider: { data_collection: 'deny' }, ...(kadr && { image_config: kadr }) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`${r.status} ${String(j.error?.message || '').slice(0, 200)}`);
  const m = j.choices?.[0]?.message, u = m?.images?.[0]?.image_url?.url;
  if (typeof u === 'string' && u.startsWith('data:image/')) return { u, koszt: j.usage?.cost };
  if (typeof m?.content === 'string' && m.content.includes('NO_ROOM')) throw new Blad('odmowa', 422);
  throw new Error('odpowiedz bez obrazu');
}

const foto = (url) => ({ type: 'image_url', image_url: { url } });

function wizualizacja(d) {
  const czesci = Object.hasOwn(CZESCI, d.zakres) ? CZESCI[d.zakres] : null;
  if (!czesci || d.zgoda !== true || !d.plytki || !d.probki) throw new Blad('dane', 400);
  return { tresc: [{ type: 'text', text: polecenie(d, czesci) }, foto(obraz(d.zdjecie, MAX_ZDJECIE)), ...czesci.map((k) => foto(obraz(d.probki[k], MAX_PROBKA)))], opis: d.zakres, kadr: { image_size: '2K' } };
}
async function studio(d, env, sygnal) {
  let spis = null;
  if (d.ujecie !== 'ogolne') spis = (await sprawdzSpis(env, d)) || (await spisz(env, obraz(d.wzorzec, MAX_ZDJECIE), sygnal));
  const { tekst, obrazy } = polecenieStudia(d, spis);
  return {
    tresc: [{ type: 'text', text: tekst }, ...obrazy.map(foto)], opis: `${d.pomieszczenie}/${d.ujecie}${spis ? '+spis' : ''}`, kadr: { aspect_ratio: '4:5', image_size: '2K' },
    // pierwszy kadr: od razu spisujemy, co na nim jest, i oddajemy spis z podpisem do nastepnych zapytan
    poObrazie: d.ujecie === 'ogolne' ? async (u) => { const t = await spisz(env, u, sygnal); return t ? { spis: t, podpis: await (await podpis(env, t)).s() } : {}; } : null,
  };
}
const TRASY = { '/wizualizacja': wizualizacja, '/studio': studio };

async function obsluz(trasa, request, env, ctx, origin) {
  const ip = request.headers.get('CF-Connecting-IP') || 'lokalnie';
  if (!env.OPENROUTER_API_KEY) throw new Blad('brak_klucza', 503);
  if (!(await env.MINUTA.limit({ key: ip })).success) throw new Blad('limit_minuta', 429);

  const d = await czytaj(request);
  if (!d || typeof d !== 'object') throw new Blad('dane', 400);
  if (trasa === '/wizualizacja') await turnstile(env, d.turnstile, ip);   // seria kadrow to kilka zapytan naraz, a token jest jednorazowy

  if (trasa === '/studio') polecenieStudia({ ...d, wzorzec: d.ujecie === 'ogolne' ? undefined : d.wzorzec }, null);  // zle dane: blad przed pobraniem limitu
  else wizualizacja(d);
  const licznik = env.LICZNIK.get(env.LICZNIK.idFromName('salon')), bilet = await licznik.wez(ip, Number(env.LIMIT_IP) || 6, Number(env.LIMIT_DZIEN) || 120);
  if (!bilet) throw new Blad('limit', 429);

  const t0 = Date.now(), sygnal = AbortSignal.timeout(CZAS_MS);
  let blad, tresc, opis, kadr, poObrazie;
  try { ({ tresc, opis, kadr, poObrazie } = await TRASY[trasa](d, env, sygnal)); } catch (e) { ctx.waitUntil(licznik.oddaj(bilet.klucz)); throw e; }
  for (const nazwa of String(env.MODELE).split(',').map((x) => x.trim()).filter(Boolean)) {
    try {
      const { u, koszt } = await model(env, nazwa, tresc, sygnal, kadr);
      console.log(JSON.stringify({ co: trasa, model: nazwa, ms: Date.now() - t0, opis, koszt }));
      return json({ obraz: u, zostalo: bilet.zostalo, ...(poObrazie ? await poObrazie(u).catch(() => ({})) : {}) }, 200, origin);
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
    if (!Object.hasOwn(TRASY, url.pathname)) return json({ blad: 'nie_ma' }, 404, origin);
    if (!origin) return json({ blad: 'zrodlo' }, 403, null);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...naglowki(origin), 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    if (request.method !== 'POST') return json({ blad: 'metoda' }, 405, origin);
    try { return await obsluz(url.pathname, request, env, ctx, origin); } catch (e) {
      if (e instanceof Blad) return json({ blad: e.kod }, e.status, origin);
      console.error(JSON.stringify({ co: 'blad', blad: e instanceof Error ? e.message : String(e) }));
      return json({ blad: 'serwer' }, 500, origin);
    }
  },
};
