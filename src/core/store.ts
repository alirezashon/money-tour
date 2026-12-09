import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { existsSync } from "node:fs";
import {
  chmod,
  mkdir,
  open,
  readFile,
  rename,
  stat,
  unlink,
} from "node:fs/promises";
import { join } from "node:path";
import { configuredKey, storageDirectory, monitorContext } from "./context.js";
import type { MonitorView, StoredMonitor, MonitorData } from "../types.js";

type StoreFile = MonitorData;

const STORE_VERSION = 1;
const LOCK_STALE_MS = 120_000;

export class MonitorStoreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MonitorStoreError";
  }
}

async function ensureDirectory() {
  const directory = storageDirectory();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  if (process.platform !== "win32") await chmod(directory, 0o700);
  return directory;
}

async function encryptionKey(directory: string) {
  let secret = configuredKey()?.trim();
  if (!secret) {
    const keyPath = join(directory, "storage.key");
    try {
      secret = (await readFile(keyPath, "utf8")).trim();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      // Never generate a replacement key for an existing encrypted store.
      if (existsSync(storePath(directory))) throw new MonitorStoreError("کلید ذخیره‌سازی پیدا نشد؛ کلید اصلی را بازیابی کنید.");
      const release = await acquireLock(join(directory, "key.lock"));
      try {
        if (existsSync(keyPath)) secret = (await readFile(keyPath, "utf8")).trim();
        else {
          secret = randomBytes(32).toString("hex");
          const handle = await open(keyPath, "wx", 0o600);
          try { await handle.writeFile(secret); await handle.sync(); } finally { await handle.close(); }
        }
      } finally { await release(); }
    }
  }
  if (!secret) throw new MonitorStoreError("کلید ذخیره‌سازی معتبر نیست.");
  return createHash("sha256")
    .update("swagger-monitor-store-v1\0")
    .update(secret)
    .digest();
}

async function acquireLock(path: string) {
  const timeoutAt = Date.now() + 20_000;
  while (Date.now() < timeoutAt) {
    try {
      const handle = await open(path, "wx", 0o600);
      await handle.writeFile(`${process.pid}:${Date.now()}`);
      return async () => {
        await handle.close().catch(() => undefined);
        await unlink(path).catch(() => undefined);
      };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EEXIST") throw error;

      try {
        const details = await stat(path);
        if (Date.now() - details.mtimeMs > LOCK_STALE_MS) {
          await unlink(path).catch(() => undefined);
          continue;
        }
      } catch {
        continue;
      }

      await new Promise((resolvePromise) => setTimeout(resolvePromise, 40));
    }
  }

  throw new MonitorStoreError(
    "ذخیره‌سازی مانیتورها مشغول است؛ دوباره تلاش کنید.",
  );
}

function storePath(directory: string) {
  return join(directory, "monitors.enc");
}

async function readStore(directory: string): Promise<StoreFile> {
  const path = storePath(directory);
  if (!existsSync(path)) return { version: STORE_VERSION, monitors: [] };

  try {
    const encrypted = Buffer.from(await readFile(path, "utf8"), "base64");
    if (encrypted.length < 29) throw new Error("invalid store");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      await encryptionKey(directory),
      encrypted.subarray(0, 12),
    );
    decipher.setAuthTag(encrypted.subarray(12, 28));
    const plaintext = Buffer.concat([
      decipher.update(encrypted.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
    const parsed = JSON.parse(plaintext) as Partial<StoreFile>;
    if (parsed.version !== STORE_VERSION || !Array.isArray(parsed.monitors)) {
      throw new Error("invalid store");
    }
    return parsed as StoreFile;
  } catch {
    throw new MonitorStoreError(
      "پروندهٔ محلی مانیتورها قابل خواندن نیست؛ تنظیمات برای حفظ امنیت بازیابی نشد.",
    );
  }
}

async function writeStore(directory: string, store: StoreFile) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await encryptionKey(directory), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(store)),
    cipher.final(),
  ]);
  const encrypted = Buffer.concat([
    iv,
    cipher.getAuthTag(),
    ciphertext,
  ]).toString("base64");
  const target = storePath(directory);
  const temporary = `${target}.${randomUUID()}.tmp`;
  const handle = await open(temporary, "wx", 0o600);
  try {
    await handle.writeFile(encrypted, "utf8");
    await handle.sync();
  } finally {
    await handle.close();
  }

  try {
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
  if (process.platform !== "win32") await chmod(target, 0o600);
}

export async function acquireMonitorRunLock(id: string) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) throw new MonitorStoreError("شناسهٔ پایش معتبر نیست.");
  const adapter = monitorContext.getStore()?.storage;
  if (adapter) return adapter.lock(`run-${id}`);
  const directory = await ensureDirectory();
  return acquireLock(join(directory, `run-${id}.lock`));
}

export async function mutateStore<T>(mutator: (store: StoreFile) => T | Promise<T>) {
  const adapter = monitorContext.getStore()?.storage;
  if (adapter) {
    const release = await adapter.lock('store');
    try { const store = await adapter.read() ?? { version: 1, monitors: [] }; const value = await mutator(store); await adapter.write(store); return value; }
    finally { await release(); }
  }
  const directory = await ensureDirectory();
  const release = await acquireLock(join(directory, "store.lock"));
  try {
    const store = await readStore(directory);
    const value = await mutator(store);
    await writeStore(directory, store);
    return value;
  } finally {
    await release();
  }
}

export async function listStoredMonitors() {
  const { monitors } = await readMonitorData();
  return monitors.sort((left, right) =>
    left.createdAt.localeCompare(right.createdAt),
  );
}

export async function readMonitorData(): Promise<MonitorData> {
  const adapter = monitorContext.getStore()?.storage;
  if (adapter) return await adapter.read() ?? { version: 1, monitors: [] };
  return readStore(await ensureDirectory());
}

export async function getStoredMonitor(id: string) {
  const monitors = await listStoredMonitors();
  return monitors.find((monitor) => monitor.id === id) ?? null;
}

export async function createStoredMonitor(
  input: Omit<
    StoredMonitor,
    "id" | "createdAt" | "updatedAt" | "nextRunAt" | "result"
  >,
) {
  const now = new Date().toISOString();
  const monitor: StoredMonitor = {
    ...input,
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    nextRunAt: now,
    result: null,
  };
  await mutateStore((store) => store.monitors.unshift(monitor));
  return monitor;
}

export async function updateStoredMonitor(
  id: string,
  update: (monitor: StoredMonitor) => void,
) {
  return mutateStore((store) => {
    const monitor = store.monitors.find((item) => item.id === id);
    if (!monitor) return null;
    update(monitor);
    monitor.updatedAt = new Date().toISOString();
    return monitor;
  });
}

export async function removeStoredMonitor(id: string) {
  return mutateStore((store) => {
    const index = store.monitors.findIndex((monitor) => monitor.id === id);
    if (index < 0) return false;
    store.monitors.splice(index, 1);
    return true;
  });
}

export function toMonitorView(monitor: StoredMonitor): MonitorView {
  const {
    pathParameters,
    queryParameters,
    headers,
    webhookUrl,
    webhookSecret,
    probe,
    pendingNotifications: _pendingNotifications,
    ...publicMonitor
  } = monitor;
  void pathParameters;
  void queryParameters;
  void webhookUrl;
  void webhookSecret;
  return {
    ...publicMonitor,
    hasCredentials: Object.keys(headers).length > 0,
    headerNames: Object.keys(headers),
    hasWebhook: Boolean(monitor.webhookUrl),
    probeType: probe?.type,
    probeCriteria: probe && {
      recordType: probe.recordType, minDays: probe.minDays, maxAgeSeconds: probe.maxAgeSeconds,
      minFreePercent: probe.minFreePercent, maxCpuPercent: probe.maxCpuPercent,
      maxMemoryPercent: probe.maxMemoryPercent, maxLatencyMs: probe.maxLatencyMs,
      matchesContent: Boolean(probe.contains || ((probe.type === 'http' || probe.type === 'http2') && probe.jsonPath)),
    },
  };
}
