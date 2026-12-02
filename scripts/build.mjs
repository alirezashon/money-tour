import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run('node_modules/typescript/bin/tsc', ['-p', 'tsconfig.json']);
await mkdir('dist/public', { recursive: true });
await writeFile('dist/public/theme.js', `(()=>{const d=document.documentElement,p=document.querySelector('meta[name="monitor-base-path"]').content,k='swagger-monitor:'+(p||'/')+':';let t='dark',l=document.querySelector('meta[name="monitor-language"]').content;try{t=localStorage.getItem(k+'theme')||localStorage.getItem('swagger-monitor-theme');l=localStorage.getItem(k+'language')||l}catch{}d.dataset.theme=t==='light'?'light':'dark';d.style.colorScheme=d.dataset.theme;d.lang=l==='en'||l==='ar'?l:'fa';d.dir=d.lang==='en'?'ltr':'rtl'})()`);
await build({
  entryPoints: ['src/ui/main.tsx'], bundle: true, minify: true,
  outfile: 'dist/public/app.js', platform: 'browser', target: 'es2022',
  jsx: 'automatic', tsconfig: 'tsconfig.ui.json',
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.woff2': 'file' }, assetNames: 'fonts/[name]-[hash]',
});
run('node_modules/@tailwindcss/cli/dist/index.mjs', ['-i', 'src/ui/styles.css', '-o', 'dist/public/styles.css', '--minify']);
await writeFile('dist/public/index.html', `<!doctype html>
<html lang="fa" dir="rtl" data-theme="dark"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="monitor-language" content="__MONITOR_LANGUAGE__"><meta name="monitor-base-path" content="__MONITOR_BASE_PATH__"><meta name="color-scheme" content="dark light"><script src="__MONITOR_BASE_PATH__/theme.js"></script><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%237c3aed'/%3E%3Cpath d='M10 34h10l7-18 10 32 7-14h10' fill='none' stroke='white' stroke-width='4'/%3E%3C/svg%3E"><title>پایش سرویس‌های API</title><link rel="stylesheet" href="__MONITOR_BASE_PATH__/styles.css"><link rel="stylesheet" href="__MONITOR_BASE_PATH__/app.css"></head><body><div id="root"></div><script type="module" src="__MONITOR_BASE_PATH__/app.js"></script></body></html>`);
console.log('Built library, CLI, types and dashboard.');
