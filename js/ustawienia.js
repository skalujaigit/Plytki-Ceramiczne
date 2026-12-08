/* Jedyny plik do podmiany przy wdrozeniu. Zadnych kluczy API: klucz modelu siedzi w sekretach Workera. */
export const USTAWIENIA = {
  AI_URL: 'https://plytki-pawlak-ai.sergiuszserafin26.workers.dev', // adres Workera, np. https://plytki-ai.twoje-konto.workers.dev ; puste = generatory wylaczone
  WEBHOOK_URL: '',       // dokad wysylac zapytania (Make, CRM); puste = formularz tylko pokazuje podziekowanie
  TURNSTILE_SITEKEY: '', // klucz publiczny Turnstile (opcjonalnie, razem z sekretem TURNSTILE_SECRET w Workerze)
  SALON: { tel: '507 057 218', mail: 'pphutomaszpawlak@wp.pl' },
};

/* Pomiar: na razie tylko dataLayer i zdarzenie na stronie. GA4 / piksel Meta podepnij tutaj. */
export function zdarzenie(nazwa, dane = {}) {
  (window.dataLayer = window.dataLayer || []).push({ event: nazwa, ...dane });
  window.dispatchEvent(new CustomEvent('demo:' + nazwa, { detail: dane }));
}
