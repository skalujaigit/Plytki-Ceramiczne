// Jedno miejsce z obrazami: klucz z plików treści -> plik + opis (alt).
import type { ImageMetadata } from 'astro';
const pliki = import.meta.glob<{ default: ImageMetadata }>('../obrazy/*.{webp,jpg}', { eager: true });
const tekstury = import.meta.glob<{ default: ImageMetadata }>('../obrazy/plytki/*.webp', { eager: true });
const plik = (zbior: typeof pliki, nazwa: string) => Object.entries(zbior).find(([sciezka]) => sciezka.split('/').pop()!.replace(/\.\w+$/, '') === nazwa)?.[1].default;

const ALT: Record<string, string> = {
  'hero-ciemny': 'Wizualizacja łazienki z projektu salonu: czarny marmur, drewno i kabina walk-in',
  'hero-jasny': 'Wizualizacja łazienki z projektu salonu: jasny marmur i złota armatura',
  'g-umywalka-beton': 'Wizualizacja łazienki: grafitowe ściany jak beton, podłoga jak dąb i umywalka nablatowa',
  'g-umywalka-glamour': 'Wizualizacja łazienki: biały i czarny marmur ze złotymi fugami',
  'g-wanna': 'Wizualizacja łazienki z wanną wolnostojącą: czarny marmur, drewniana ściana i czarna armatura',
  'g-szeroki': 'Wizualizacja łazienki z wanną wolnostojącą, szafką z drewnianym blatem i ścianami jak beton',
  'g-prysznic-skand': 'Wizualizacja łazienki: białe cegiełki, lastryko, podłoga w jodełkę i kabina walk-in',
  'g-szeroki-marmur': 'Wizualizacja łazienki z wanną wolnostojącą: jasny marmur i ściana jak trawertyn',
  'g-wanna-glamour': 'Wizualizacja łazienki z wanną wolnostojącą: biały i czarny marmur ze złotą armaturą',
  'g-umywalka-skand': 'Wizualizacja łazienki: lastryko, białe cegiełki, podłoga w jodełkę i drewniana szafka',
  'lazienka-jasna': 'Łazienka z białym marmurem, czarną ścianą prysznica i złotą armaturą',
  'lazienka-szara': 'Łazienka z szarymi płytkami jak beton i podłogą jak drewno',
  przyklad: 'Wnętrze łazienki zaprojektowane w generatorze wnętrz',
  kuchnia: 'Kuchnia z wyspą i płytkami nad blatem',
  'salon-kominek': 'Salon z kominkiem obłożonym płytkami i podłogą z dużych płyt',
  'projekt-a-1': 'Projekt 3D łazienki: czarny marmur ze złotymi żyłkami, płytki jak drewno, kabina walk-in',
  'projekt-a-2': 'Projekt 3D łazienki: kabina prysznicowa ze złotą deszczownicą i dwie umywalki nablatowe',
  'projekt-b-1': 'Projekt 3D łazienki: jasny marmur, szafka z drewnianym blatem i okrągłe lustro',
  'projekt-b-2': 'Projekt 3D łazienki: wanna wolnostojąca przy ciemnej ścianie dekoracyjnej',
  'projekt-b-3': 'Projekt 3D łazienki: WC i bidet podwieszane, kabina z miedzianą deszczownicą',
  'projekt-b-4': 'Projekt 3D łazienki: wanna wolnostojąca, półka i miedziana armatura',
  umywalka: 'Łazienka z umywalką nablatową i lustrem',
  wanna: 'Łazienka z wanną',
  wc: 'Mała łazienka z WC',
};

export function obraz(klucz?: string) {
  const src = klucz ? plik(pliki, klucz) : undefined;
  return src ? { src, alt: ALT[klucz!] ?? '' } : undefined;
}
export const tekstura = (arkusz: string) => plik(tekstury, arkusz);
