/* Jedyny plik do podmiany przy wdrożeniu narzędzi. Żadnych kluczy API: klucze siedzą w sekretach Workerów. */
export const USTAWIENIA = {
  // Worker z modelem AI (demo/worker). Puste = oba generatory wyłączone.
  AI_URL: 'https://plytki-pawlak-ai.sergiuszserafin26.workers.dev',
  // Worker formularza (worker-formularz). Puste = formularz nie udaje wysyłki, tylko proponuje telefon albo e-mail.
  FORMULARZ_URL: '',
  // Klucz publiczny Turnstile (opcjonalnie, razem z sekretem TURNSTILE_SECRET w obu Workerach).
  TURNSTILE_SITEKEY: '',
};

/* Pomiar: zdarzenia trafiają do dataLayer. GA4 albo piksel podpina się do dataLayer (patrz WDROZENIE.md). */
export function zdarzenie(nazwa: string, dane: Record<string, unknown> = {}) {
  ((window as any).dataLayer ||= []).push({ event: nazwa, ...dane });
}
