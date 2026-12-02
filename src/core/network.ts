import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { realpath } from 'node:fs/promises';
import { relative, isAbsolute } from 'node:path';
import { ipIsUnsafe } from './guard.js';
import { monitorContext } from './context.js';

export function hostname(value: string) {
  const host = value.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host.length > 253 || (!isIP(host) && !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(host))) throw new Error('Invalid host');
  return host;
}
export async function resolveTarget(value: string) {
  const host = hostname(value);
  const explicitlyAllowed = monitorContext.getStore()?.allowedHosts?.some(item => item.toLowerCase() === host) ?? false;
  const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true, verbatim: true });
  if (!addresses.length || (!explicitlyAllowed && addresses.some(item => ipIsUnsafe(item.address)))) throw new Error('Target is not allowed');
  const preferred = addresses.find(item=>item.family===4) ?? addresses[0]!;
  return { host, address: preferred.address, family: preferred.family };
}
export async function allowedFile(value: string) {
  const target = await realpath(value);
  for (const root of monitorContext.getStore()?.fileRoots ?? []) {
    const resolved = await realpath(root);
    const child = relative(resolved, target);
    if (child === '' || (!child.startsWith('..') && !isAbsolute(child))) return target;
  }
  throw new Error('File root is not allowed');
}
