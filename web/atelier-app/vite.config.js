import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { mkdirSync, copyFileSync } from 'node:fs';
export default defineConfig({
  base: '/atelier/', plugins: [svelte(), tailwindcss(), {name:'standalone-entries',closeBundle(){for(const page of ['combat','forge']){const dest=fileURLToPath(new URL(`../public/${page}/`,import.meta.url));mkdirSync(dest,{recursive:true});copyFileSync(fileURLToPath(new URL(`../public/atelier/${page}.html`,import.meta.url)),dest+'index.html');}}}],
  resolve: { alias: { '@owlbear-rodeo/sdk': fileURLToPath(new URL('./src/localObr.js', import.meta.url)) } },
  build: { outDir: '../public/atelier', emptyOutDir: true, rollupOptions: {input: {main:fileURLToPath(new URL('./index.html',import.meta.url)),widgets:fileURLToPath(new URL('./initiative-widgets.html',import.meta.url)),combat:fileURLToPath(new URL('./combat.html',import.meta.url)),dice:fileURLToPath(new URL('./dice.html',import.meta.url)),forge:fileURLToPath(new URL('./forge.html',import.meta.url))}} },
});
