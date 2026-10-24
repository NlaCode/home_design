// Empacota o app inteiro em um único arquivo CasaSim.html (abre com duplo clique, funciona offline).
// Uso: node build.mjs          (gera uma vez)
//      node build.mjs --watch  (regera a cada alteração em src/)
import * as esbuild from 'esbuild';
import fs from 'fs';

async function build() {
  const t0 = Date.now();
  const r = await esbuild.build({
    entryPoints: ['src/main.js'],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    write: false,
    legalComments: 'none',
    logLevel: 'warning',
  });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const css = fs.readFileSync('src/style.css', 'utf8');
  let html = fs.readFileSync('src/index.html', 'utf8');
  html = html.replace('/*CSS*/', () => css).replace('<!--APP-->', () => `<script>${js}</script>`);
  fs.writeFileSync('CasaSim.html', html);
  // versão online (página publicada): sem <html>/<head>/<body>, com aviso de recursos bloqueados
  const online = html
    .replace(/<!doctype html>\s*<html[^>]*>\s*<head>/i, '')
    .replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<script>window.CASASIM_ONLINE=true</script>')
    .replace('<meta charset="utf-8">', '')
    .replace(/<\/head>\s*<body([^>]*)>/i, '')
    .replace(/<\/body>\s*<\/html>\s*$/i, '');
  fs.mkdirSync('online', { recursive: true });
  fs.writeFileSync('online/CasaSim.html', online);
  console.log(`CasaSim.html gerado (${(html.length / 1024).toFixed(0)} KB) em ${Date.now() - t0} ms`);
}

await build();
if (process.argv.includes('--watch')) {
  let timer = null;
  fs.watch('src', { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => build().catch((e) => console.error(e.message)), 150);
  });
  console.log('Observando src/ ...');
}
