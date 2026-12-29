import { readdirSync, statSync } from 'node:fs';
import { defineConfig } from 'vite';

const city = new URL('./public/city/', import.meta.url);

export default defineConfig({
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  // розміри файлів міста для смуги завантаження (src/core/progress.ts)
  define: { __CITY_SIZES__: JSON.stringify(Object.fromEntries(readdirSync(city).map((f) => [f, statSync(new URL(f, city)).size]))) },
});
