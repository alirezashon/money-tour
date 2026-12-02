import {access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';

// Git installs run prepare after installing build dependencies. npm tarballs
// already contain dist and do not need to compile anything in the host app.
try {
  await Promise.all(['dist/index.js','dist/server.js','dist/public/index.html','dist/public/app.js','dist/index.d.ts'].map(path=>access(path)));
} catch {
  const result=spawnSync(process.execPath,['scripts/build.mjs'],{stdio:'inherit'});
  if(result.status!==0)process.exit(result.status??1);
}
