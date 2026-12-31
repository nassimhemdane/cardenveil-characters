import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { mkdirSync, copyFileSync, readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Phone mode: list the files of the Atelier and of the dice window so they work offline.
function phoneWorker() {
  const here = path => fileURLToPath(new URL(path, import.meta.url));
  return { name: 'phone-worker', generateBundle: { order: 'post', handler(_, bundle) {
    const files = new Set();
    const visit = name => {
      const chunk = bundle[name]; if (!chunk || files.has(name)) return; files.add(name);
      for (const next of [...chunk.imports ?? [], ...chunk.dynamicImports ?? [], ...chunk.viteMetadata?.importedCss ?? [], ...chunk.viteMetadata?.importedAssets ?? []]) visit(next);
    };
    for (const chunk of Object.values(bundle)) if (chunk.isEntry && ['main', 'dice'].includes(chunk.name)) visit(chunk.fileName);
    const models = readdirSync(here('./public/dice')).filter(n => n.endsWith('.glb')).map(n => `dice/${n}`);
    const list = ['', 'dice.html', ...files, ...models].map(n => `/atelier/${n}`), template = readFileSync(here('./src/phone/sw.template.js'), 'utf8');
    // index.html and dice.html name the hashed files: the list alone identifies a version.
    const version = createHash('sha256').update(template + list.join()).digest('hex').slice(0, 12);
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: template.replace('__FILES__', () => JSON.stringify(list)).replace('__VERSION__', version) });
  } } };
}
export default defineConfig({
  base: '/atelier/', plugins: [svelte(), tailwindcss(), phoneWorker(), {name:'standalone-entries',closeBundle(){for(const page of ['combat','forge']){const dest=fileURLToPath(new URL(`../public/${page}/`,import.meta.url));mkdirSync(dest,{recursive:true});copyFileSync(fileURLToPath(new URL(`../public/atelier/${page}.html`,import.meta.url)),dest+'index.html');}}}],
  resolve: { alias: { '@owlbear-rodeo/sdk': fileURLToPath(new URL('./src/localObr.js', import.meta.url)) } },
  build: { outDir: '../public/atelier', emptyOutDir: true, rollupOptions: {input: {main:fileURLToPath(new URL('./index.html',import.meta.url)),widgets:fileURLToPath(new URL('./initiative-widgets.html',import.meta.url)),combat:fileURLToPath(new URL('./combat.html',import.meta.url)),dice:fileURLToPath(new URL('./dice.html',import.meta.url)),forge:fileURLToPath(new URL('./forge.html',import.meta.url))}} },
});
