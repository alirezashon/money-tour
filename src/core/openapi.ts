import { publicTransport } from './public-transport.js';
import { loadFeature } from '../features.js';

async function parseDocument(content: string) {
  try { return JSON.parse(content); }
  catch { return (await loadFeature('yaml')).parse(content, { maxAliasCount: 50 }); }
}
import { validatePublicHttpUrl } from './guard.js';
import type { MonitorOperation, MonitorParameter } from '../types.js';

const MAX_SPEC_BYTES = 5 * 1024 * 1024;
const METHODS = new Set(['get', 'head', 'options', 'post', 'put', 'patch', 'delete', 'trace']);
export class OpenApiError extends Error {
  constructor(message: string, readonly status = 400) { super(message); this.name = 'OpenApiError'; }
}
const record = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown, limit = 3000) => typeof value === 'string' ? value.slice(0, limit) : '';

export function resolveOpenApiUrl(source: string) {
  let url: URL;
  try { url = new URL(source); } catch { throw new OpenApiError('نشانی Swagger معتبر نیست.'); }
  url.hash = '';
  if (/\.(json|ya?ml)$/i.test(url.pathname) || /(?:api-docs|openapi|swagger\.json)\/?$/i.test(url.pathname)) return url.href;
  if (/\/docs(?:\/[a-z0-9_-]+)?\/?$/i.test(url.pathname)) url.pathname = url.pathname.replace(/\/docs(?:\/[a-z0-9_-]+)?\/?$/i, '/openapi.json');
  else url.pathname = `${url.pathname.replace(/\/$/, '')}/openapi.json`;
  return url.href;
}

function localRef(value: unknown, root: Record<string, unknown>): Record<string, unknown> {
  let current = record(value);
  const seen = new Set<string>();
  while (typeof current.$ref === 'string') {
    const ref = current.$ref;
    if (!ref.startsWith('#/') || seen.has(ref) || seen.size > 30) return {};
    seen.add(ref);
    let target: unknown = root;
    for (const part of ref.slice(2).split('/')) {
      const key = part.replace(/~1/g, '/').replace(/~0/g, '~');
      const node = record(target);
      target = Object.hasOwn(node, key) ? node[key] : undefined;
    }
    current = record(target);
  }
  return current;
}

export function parseOpenApiDocument(raw: unknown, sourceUrl: string, specUrl = sourceUrl) {
  const document = record(raw);
  if (!(text(document.openapi).startsWith('3.') || document.swagger === '2.0') || !document.paths || typeof document.paths !== 'object') throw new OpenApiError('سند باید قرارداد OpenAPI 3 یا Swagger 2 باشد.');
  const info = record(document.info);
  const source = new URL(specUrl);
  const requiresAuth = Array.isArray(document.security) && document.security.length > 0;
  const normalizeServers = (items: unknown) => Array.isArray(items) ? items.map(item => {
    const server = record(item);
    const variables = record(server.variables);
    const expanded = text(server.url, 2000).replace(/\{([^{}]+)\}/g, (_, key: string) => String(record(variables[key]).default ?? `{${key}}`));
    let url = '';
    try { url = new URL(expanded, source).href.replace(/\/$/, ''); } catch { /* Ignore invalid server entries. */ }
    return { url, description: text(server.description, 200) };
  }).filter(item => item.url) : [];
  let servers = normalizeServers(document.servers);
  if (document.swagger === '2.0') {
    const protocols = Array.isArray(document.schemes) ? document.schemes : [source.protocol.slice(0, -1)];
    servers = protocols.filter(scheme => scheme === 'http' || scheme === 'https').map(scheme => ({
      url: new URL(`${scheme}://${text(document.host) || source.host}${text(document.basePath) || '/'}`).href.replace(/\/$/, ''), description: '',
    }));
  }
  if (!servers.length) servers = [{ url: source.origin, description: '' }];
  const operations: MonitorOperation[] = [];
  for (const [path, item] of Object.entries(record(document.paths))) {
    const pathItem = localRef(item, document);
    for (const [method, value] of Object.entries(pathItem)) {
      if (!METHODS.has(method.toLowerCase())) continue;
      const operation = localRef(value, document);
      const parameters = new Map<string, MonitorParameter>();
      for (const parameter of [...(Array.isArray(pathItem.parameters) ? pathItem.parameters : []), ...(Array.isArray(operation.parameters) ? operation.parameters : [])]) {
        const entry = localRef(parameter, document);
        const location = entry.in;
        if (typeof entry.name !== 'string' || !['path', 'query', 'header', 'cookie'].includes(String(location))) continue;
        const schema = localRef(entry.schema || entry, document);
        parameters.set(`${location}:${entry.name}`, {
          name: entry.name, in: location as MonitorParameter['in'], required: entry.required === true || location === 'path',
          description: text(entry.description, 1000), type: `${text(schema.type, 60) || 'string'}${schema.format ? ` (${text(schema.format, 30)})` : ''}`,
        });
      }
      const operationServers = normalizeServers(operation.servers || pathItem.servers);
      operations.push({
        method: method.toUpperCase(), path, summary: text(operation.summary || operation.operationId, 240),
        operationId: text(operation.operationId, 240), description: text(operation.description),
        tags: Array.isArray(operation.tags) ? operation.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 8) : [],
        parameters: [...parameters.values()],
        responses: Object.entries(record(operation.responses)).slice(0, 12).map(([status, response]) => ({ status, description: text(localRef(response, document).description, 240) })),
        requiresAuth: Array.isArray(operation.security) ? operation.security.length > 0 : requiresAuth,
        ...(operationServers.length ? { serverUrl: operationServers[0]!.url } : {}),
      });
    }
  }
  return { sourceUrl, specUrl, title: text(info.title, 200) || 'OpenAPI', version: text(info.version, 80), description: text(info.description, 1000), servers, operations };
}

async function readSource(rawUrl: string, redirects = 0): Promise<{ content: string; url: string }> {
  const url = await validatePublicHttpUrl(rawUrl);
  const response = await publicTransport.fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000), headers: { accept: 'application/json, application/yaml, text/yaml, text/html' } });
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    await response.body?.cancel();
    const location = response.headers.get('location');
    if (!location || redirects >= 3) throw new OpenApiError('مسیر Swagger بیش از حد تغییر کرده است.');
    return readSource(new URL(location, url).href, redirects + 1);
  }
  if (!response.ok) { await response.body?.cancel(); throw new OpenApiError(`دریافت Swagger با وضعیت ${response.status} انجام نشد.`, 502); }
  if (Number(response.headers.get('content-length')) > MAX_SPEC_BYTES) { await response.body?.cancel(); throw new OpenApiError('حجم قرارداد بیش از حد مجاز است.', 413); }
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (response.body) for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_SPEC_BYTES) { throw new OpenApiError('حجم قرارداد بیش از حد مجاز است.', 413); }
    chunks.push(chunk);
  }
  return { content: Buffer.concat(chunks).toString('utf8'), url: url.href };
}

export async function loadOpenApiDocument(sourceUrl: string) {
  await validatePublicHttpUrl(sourceUrl);
  let loaded: { content: string; url: string };
  try { loaded = await readSource(sourceUrl); } catch (error) {
    const resolved = resolveOpenApiUrl(sourceUrl);
    if (resolved === sourceUrl) throw error;
    const fallback = await readSource(resolved);
    return parseOpenApiDocument(await parseDocument(fallback.content), sourceUrl, fallback.url);
  }
  const { content } = loaded;
  if (!/^\s*</.test(content)) return parseOpenApiDocument(await parseDocument(content), sourceUrl, loaded.url);
  // Swagger UI can configure its document inline or in swagger-initializer.js.
  const findSpec = (text: string) => text.match(/["']?\burl["']?\s*:\s*["']([^"']+)["']/)?.[1] || text.match(/fetch\s*\(\s*["']([^"']+\.(?:json|ya?ml))["']/)?.[1];
  let spec = findSpec(content);
  if (!spec) {
    const initializer = content.match(/src\s*=\s*["']([^"']*swagger-initializer\.js[^"']*)["']/)?.[1];
    if (initializer) {
      const scriptUrl = new URL(initializer, loaded.url);
      if (scriptUrl.origin === new URL(loaded.url).origin) spec = findSpec((await readSource(scriptUrl.href)).content);
    }
  }
  const specUrl = spec ? new URL(spec, loaded.url).href : resolveOpenApiUrl(loaded.url);
  if (specUrl === sourceUrl) throw new OpenApiError('نشانی مستقیم قرارداد JSON یا YAML را وارد کنید.');
  const contract = await readSource(specUrl);
  return parseOpenApiDocument(await parseDocument(contract.content), sourceUrl, contract.url);
}
