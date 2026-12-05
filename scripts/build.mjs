import { build } from 'esbuild';
import { mkdir, writeFile, copyFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run('node_modules/typescript/bin/tsc', ['-p', 'tsconfig.json']);
await mkdir('dist/public', { recursive: true });
await copyFile('brand/money-tour.webp','dist/public/money-tour.webp');
await writeFile('dist/public/theme.js', `(()=>{const d=document.documentElement,p=document.querySelector('meta[name="monitor-base-path"]').content,k='swagger-monitor:'+(p||'/')+':';let t='dark',l=document.querySelector('meta[name="monitor-language"]').content;try{t=localStorage.getItem(k+'theme')||localStorage.getItem('swagger-monitor-theme');l=localStorage.getItem(k+'language')||l}catch{}d.dataset.theme=t==='light'?'light':'dark';d.style.colorScheme=d.dataset.theme;d.lang=l==='fa'||l==='ar'?l:'en';d.dir=d.lang==='en'?'ltr':'rtl'})()`);
await build({
  entryPoints: ['src/ui/main.tsx'], bundle: true, minify: true,
  outfile: 'dist/public/app.js', platform: 'browser', target: 'es2022',
  jsx: 'automatic', tsconfig: 'tsconfig.ui.json',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'file' }, assetNames: 'fonts/[name]-[hash]',
});
run('node_modules/@tailwindcss/cli/dist/index.mjs', ['-i', 'src/ui/styles.css', '-o', 'dist/public/styles.css', '--minify']);
async function assetRevision(name) {
  const bytes = await readFile('dist/public/' + name);
  return createHash('sha256').update(bytes).digest('hex').slice(0, 12);
}
const [styleRevision, scriptRevision] = await Promise.all(['styles.css', 'app.js'].map(assetRevision));
await writeFile('dist/public/index.html', `<!doctype html>
<html lang="__MONITOR_LANGUAGE__" dir="__MONITOR_DIRECTION__" data-theme="dark"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="monitor-language" content="__MONITOR_LANGUAGE__"><meta name="monitor-base-path" content="__MONITOR_BASE_PATH__"><meta name="color-scheme" content="dark light"><script src="__MONITOR_BASE_PATH__/theme.js"></script><link rel="icon" href="__MONITOR_BASE_PATH__/money-tour.webp"><title>Money Tour</title><link rel="stylesheet" href="__MONITOR_BASE_PATH__/styles.css?v=${styleRevision}"><link rel="stylesheet" href="__MONITOR_BASE_PATH__/app.css"></head><body><div id="root"></div><script type="module" src="__MONITOR_BASE_PATH__/app.js?v=${scriptRevision}"></script></body></html>`);
console.log('Built library, CLI, types and dashboard.');
