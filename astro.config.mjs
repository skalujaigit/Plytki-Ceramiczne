// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://plytkiceramicznepawlak.pl',
  trailingSlash: 'always',
  integrations: [sitemap()],
  // 5175: jedyny lokalny adres, z którego Worker AI przyjmuje zapytania (ALLOWED_ORIGINS)
  server: { port: 5175 },
  devToolbar: { enabled: false },
});
