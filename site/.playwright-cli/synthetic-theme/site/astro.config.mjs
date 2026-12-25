// @ts-check
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

const src = new URL('./src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

// Static output under /money/cards/ on oriz.in.
export default defineConfig({
  site: 'https://oriz.in',
  srcDir: './src',
  outDir: './out',
  publicDir: './src/public',
  output: 'static',
  trailingSlash: 'always',
  integrations: [react()],
  build: { format: 'directory', assets: 'money/cards/_astro' },
  vite: { plugins: [tailwindcss()], resolve: { alias: { '@': src } } },
});
