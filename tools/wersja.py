"""Dopisuje numer wersji do adresow plikow css, js i json (?v=...), zeby przegladarka nie mieszala nowej strony ze starymi plikami z pamieci.
Numer wynika z tresci plikow, wiec bez zmian zostaje ten sam.
Uruchom przed kazda publikacja: python tools/wersja.py"""
import hashlib, pathlib, re

R = pathlib.Path(__file__).resolve().parent.parent
STRONY, JS = sorted(R.glob('*.html')), sorted((R / 'js').glob('*.js'))
V = re.compile(r'\?v=[0-9a-f]{8}')
# css/... i js/... w html, './x.js' w importach, 'data/x.json' w fetch
ADRES = {'.html': re.compile(r'((?:href|src)="(?:css|js)/[\w-]+\.(?:css|js))(?=")'), '.js': re.compile(r"('(?:\./[\w-]+\.js|data/[\w-]+\.json))(?=')")}


def czytaj(p):
    return V.sub('', p.read_bytes().decode('utf8'))


h = hashlib.sha256()
for p in [R / 'css/style.css', *JS, *sorted((R / 'data').glob('*.json'))]:
    h.update(czytaj(p).replace('\r\n', '\n').encode('utf8'))
v = h.hexdigest()[:8]
n = 0
for p in [*STRONY, *JS]:
    t, ile = ADRES[p.suffix].subn(rf'\1?v={v}', czytaj(p))
    p.write_bytes(t.encode('utf8'))
    n += ile
print(f'wersja {v}, adresow: {n}')
