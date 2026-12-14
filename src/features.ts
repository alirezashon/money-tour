import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, delimiter } from 'node:path';
import { access, mkdir, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const packages = { email: ['nodemailer', '10.6.5'], yaml: ['yaml', '2.9.1'], vazirmatn: ['@fontsource-variable/vazirmatn', '5.3.0'] } as const;
export type OptionalFeature = keyof typeof packages;
const root = fileURLToPath(new URL('../node_modules/.money-tour-features/', import.meta.url));
const pending = new Map<OptionalFeature, Promise<NodeRequire>>();
const local = createRequire(import.meta.url);
function available(require: NodeRequire, name: string) { try { require.resolve(name); return true; } catch { return false; } }

async function install(feature: OptionalFeature) {
  const [name, version] = packages[feature];
  if (available(local, name)) return local;
  const directory = join(root, feature);
  const require = createRequire(join(directory, 'package.json'));
  if (available(require, name)) return require;
  if (process.env.MONITOR_AUTO_INSTALL === 'false') throw new Error('Optional feature unavailable. Preinstall its package or enable MONITOR_AUTO_INSTALL.');
  await mkdir(root, { recursive: true });
  const lock = directory + '.lock';
  const deadline = Date.now() + 180_000;
  for (;;) {
    try { await mkdir(lock); break; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw new Error('Optional feature directory is not writable. Preinstall its package.');
      if (Date.now() > deadline) throw new Error('Optional feature installation is busy. Retry later.');
      try {
        if (Date.now() - (await stat(lock)).mtimeMs > 300_000) await rm(lock, { recursive: true, force: true });
        else await new Promise(resolve => setTimeout(resolve, 150));
      } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    }
  }
  try {
    if (available(require, name)) return require;
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'package.json'), JSON.stringify({ private: true, name: 'money-tour-feature-' + feature, version: '1.0.0' }));
    const candidates = [process.env.npm_execpath, join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), '/usr/share/nodejs/npm/bin/npm-cli.js', '/usr/lib/node_modules/npm/bin/npm-cli.js', '/usr/local/lib/node_modules/npm/bin/npm-cli.js', ...(process.env.PATH ?? '').split(delimiter).map(directory => join(directory, 'npm'))];
    let cli: string | undefined;
    for (const candidate of candidates) if (candidate) { try { const resolved = await realpath(candidate); if (!resolved.endsWith('npm-cli.js')) continue; await access(resolved); cli = resolved; break; } catch {} }
    if (!cli) throw new Error('npm is unavailable. Preinstall the optional feature package.');
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [cli!, 'install', '--prefix', directory, '--no-save', '--package-lock=false', '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund', '--fetch-retries=1', '--fetch-timeout=30000', name + '@' + version], { stdio: 'ignore', windowsHide: true });
      const timer = setTimeout(() => child.kill(), 120_000);
      child.once('error', () => { clearTimeout(timer); reject(new Error('Optional feature installation failed. Preinstall its package and retry.')); });
      child.once('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error('Optional feature installation failed. Preinstall its package and retry.')); });
    });
    if (!available(require, name)) throw new Error('Optional feature installation is incomplete.');
    return require;
  } finally { await rm(lock, { recursive: true, force: true }); }
}

/** Installs only fixed, known packages in a package-owned node_modules directory. */
export async function installFeature(feature: OptionalFeature): Promise<NodeRequire> {
  if (!Object.hasOwn(packages, feature)) throw new Error('Unknown optional feature.');
  let task = pending.get(feature);
  if (!task) { task = install(feature); pending.set(feature, task); task.catch(() => pending.delete(feature)); }
  return task;
}

export async function loadFeature(feature: 'email' | 'yaml'): Promise<any> {
  return (await installFeature(feature))(packages[feature][0]);
}

export async function fontAsset(path: string): Promise<Buffer> {
  const require = await installFeature('vazirmatn');
  const directory = dirname(require.resolve('@fontsource-variable/vazirmatn/package.json'));
  if (path === '/fonts/vazirmatn.css') return Buffer.from('@font-face{font-family:"Vazirmatn Variable";font-style:normal;font-weight:100 900;font-display:swap;src:url("./vazirmatn-arabic-wght-normal.woff2") format("woff2")}');
  if (path !== '/fonts/vazirmatn-arabic-wght-normal.woff2') throw new Error('Unknown font asset.');
  return readFile(join(directory, 'files', 'vazirmatn-arabic-wght-normal.woff2'));
}
