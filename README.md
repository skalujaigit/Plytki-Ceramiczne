# Demo dla Salonu Płytek Ceramicznych Tomasz Pawlak

Strona, na której klient dobiera płytki, liczy paczki, ogląda je w łazience i wysyła zapytanie do salonu. Zwykły HTML, CSS i moduły JS, bez budowania. Model AI działa przez osobny Cloudflare Worker.

- `index.html`: demo dla klienta salonu
- `dla-salonu.html`: krótka strona dla właściciela (co zyskuje salon)

Obie strony mają `noindex`, bo to demo.

## Uruchomienie u siebie

```
python -m http.server 5175
```

Potem otwórz http://localhost:5175. Testy kalkulatora: `node tools/test-kalkulator.mjs`.

## Ustawienia: `js/ustawienia.js`

| Pole | Co robi | Gdy puste |
|---|---|---|
| `AI_URL` | adres Workera z modelem AI | tryb pokazowy: płytki nakładane w przeglądarce na trzy gotowe łazienki, własne zdjęcie wyłączone |
| `WEBHOOK_URL` | dokąd trafia zapytanie (Make, CRM) | formularz niczego nie wysyła i mówi o tym klientowi |
| `TURNSTILE_SITEKEY` | publiczny klucz Turnstile | bez Turnstile, zostają limity na IP |

Webhook musi przyjmować `POST` z JSON-em i pozwalać na CORS z adresu strony. Zdarzenia `generator_open`, `config_change`, `ai_generate`, `lead_submit`, `tel_click` trafiają do `dataLayer`; GA4 albo piksel podpina się w funkcji `zdarzenie()`.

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
3. Ustaw limit wydatków na kluczu w OpenRouter. Worker ma własne limity: 4 próby na minutę i 30 dziennie na IP oraz 120 dziennie łącznie (`LIMIT_IP`, `LIMIT_DZIEN`).
4. Opcjonalnie Turnstile: `TURNSTILE_SITEKEY` na stronie i sekret `TURNSTILE_SECRET` w Workerze.

Worker nie zapisuje zdjęć. Zdjęcie idzie do dostawcy modelu przez OpenRouter z ustawieniem `data_collection: deny`.

## Podmiana płytek na asortyment salonu

Wszystko jest w `data/plytki.json`. Nowa płytka wymaga:

1. arkusza `assets/plytki/<arkusz>.webp`, 1280 x 1280 px, który pokazuje 1,6 x 1,6 m materiału,
2. miniatury `assets/plytki/mini/<id>.webp`,
3. wpisu w `plytki` (pole `en` to opis dla modelu AI),
4. ponownego wdrożenia Workera, bo korzysta z tego samego katalogu.

Obecne wzory są przykładowe i wygenerowane kodem (`tools/tekstury.py`). Liczba m² w paczce (`paczka`) i zużycie kleju też są przykładowe: przed wdrożeniem potrzebne są dane z salonu.

Łazienki w trybie pokazowym to wizualizacje z galerii salonu. Maski i perspektywę tworzy `tools/maski.py`.
