import { mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = new URL('./', import.meta.url);
const out = new URL('../output/hosted/', root);
const endpoint = new URL(process.env.ARIANET_BAAS_URL);
const key = process.env.ARIANET_BAAS_ANON_KEY;
if (endpoint.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(endpoint.hostname)) throw Error('HTTPS is required');
if (!key || key.startsWith('sb_secret_')) throw Error('Set the public project key');
if (key.includes('.') && JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role !== 'anon')
  throw Error('Only the anonymous project key can be bundled');
await mkdir(out, { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL('portal.jsx', root))], outfile: fileURLToPath(new URL('portal.js', out)),
  bundle: true, minify: true, target: 'es2020', jsx: 'automatic', legalComments: 'eof',
  define: { TRIAL_ENDPOINT: JSON.stringify(endpoint.origin), TRIAL_ANON_KEY: JSON.stringify(key), 'process.env.NODE_ENV': '"production"' },
});
for (const file of ['index.html','portal.css']) await copyFile(new URL(file,root),new URL(file,out));
await copyFile(new URL('../website/public/favicon.png',root),new URL('favicon.png',out));
