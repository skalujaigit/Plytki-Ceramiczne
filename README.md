# Demo dla Salonu Płytek Ceramicznych Tomasz Pawlak

Strona, na której klient wgrywa zdjęcie łazienki, wybiera styl, ogląda ją z nowymi płytkami i wysyła zapytanie do salonu. Zwykły HTML, CSS i moduły JS, bez budowania. Model AI działa przez osobny Cloudflare Worker.

- `index.html`: demo dla klienta salonu
- `wnetrza.html`: generator całych wnętrz (pomieszczenie, płytki, światło, widok z okna), potem kolejne kadry i inne kolory
- `kalkulator.html`: kalkulator płytek, osobna strona bez linku z demo
- `dla-salonu.html`: krótka strona dla właściciela (co zyskuje salon)

Wszystkie strony mają `noindex`, bo to demo.

## Uruchomienie u siebie

```
python -m http.server 5175
```

Potem otwórz http://localhost:5175.

## Publikacja

GitHub Pages publikuje gałąź `main`. Przed każdym commitem ze zmianą w `css`, `js` albo `data` uruchom:

```
python tools/wersja.py
```

Skrypt zmienia numer wersji w adresach plików. Bez tego przeglądarka przez 10 minut może połączyć nową stronę ze starym wyglądem i strona się rozjedzie.

## Ustawienia: `js/ustawienia.js`

| Pole | Co robi | Gdy puste |
|---|---|---|
| `AI_URL` | adres Workera z modelem AI | oba generatory wyłączone |
| `WEBHOOK_URL` | dokąd trafia zapytanie (Make, CRM) | formularz niczego nie wysyła i mówi o tym klientowi |
| `TURNSTILE_SITEKEY` | publiczny klucz Turnstile | bez Turnstile, zostają limity na IP |

Webhook musi przyjmować `POST` z JSON-em i pozwalać na CORS z adresu strony. Zdarzenia `generator_open`, `ai_generate`, `lead_submit`, `tel_click` trafiają do `dataLayer`; GA4 albo piksel podpina się w funkcji `zdarzenie()`.

## Model AI

```
cd worker
npx wrangler@4 deploy
npx wrangler@4 secret put OPENROUTER_API_KEY
```

Klucz żyje tylko w sekretach Workera. Nie wpisuj go do plików, repo jest publiczne.

Po wdrożeniu:

1. Wpisz adres Workera w `AI_URL`.
2. Wpisz adres strony w `ALLOWED_ORIGINS` w `worker/wrangler.jsonc` i wdróż ponownie.
3. Ustaw limit wydatków na kluczu w OpenRouter. Worker ma własne limity: 10 prób na minutę i 100 dziennie na IP oraz 120 dziennie łącznie (`LIMIT_IP`, `LIMIT_DZIEN`).
4. Opcjonalnie Turnstile: `TURNSTILE_SITEKEY` na stronie i sekret `TURNSTILE_SECRET` w Workerze.

Worker nie zapisuje zdjęć. Zdjęcie idzie do dostawcy modelu przez OpenRouter z ustawieniem `data_collection: deny`.

Worker ma dwie ścieżki: `/wizualizacja` (płytki na zdjęciu klienta) i `/studio` (wnętrza od zera). Jeden obraz ze `/studio` ma około 1856 x 2304 px i kosztuje około 0,06 USD. Kolejne kadry to trzy obrazy, każdy liczy się do limitu.

## Pomieszczenia, widoki i światło

Listy w `data/studio.json`. Pola `en`, `akcent` i `detal` to opisy dla modelu, `nazwa` widać na stronie. Po zmianie wdróż ponownie Workera.

## Podmiana płytek na asortyment salonu

Wszystko jest w `data/plytki.json`. Style w generatorze to lista `style`: każdy wskazuje płytkę na podłogę, ściany i ścianę akcentową. Nowa płytka wymaga:

1. arkusza `assets/plytki/<arkusz>.webp`, 1280 x 1280 px, który pokazuje 1,6 x 1,6 m materiału,
2. miniatury `assets/plytki/mini/<id>.webp`,
3. wpisu w `plytki` (pole `en` to opis dla modelu AI),
4. ponownego wdrożenia Workera, bo korzysta z tego samego katalogu.

Obecne wzory są przykładowe i wygenerowane kodem (`tools/tekstury.py`). Przed wdrożeniem potrzebne są zdjęcia i formaty płytek z salonu.

Przykładowe łazienki w generatorze ze zdjęć to wizualizacje z galerii salonu. Obrazy w `assets/wnetrza` pochodzą z generatora wnętrz.
