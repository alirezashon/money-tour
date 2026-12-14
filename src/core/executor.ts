import { publicTransport } from './public-transport.js';
import { randomUUID, randomBytes } from "node:crypto";
import { monitorContext } from './context.js';
import { activityMonitor, emitActivity } from "./live.js";
import { validatePublicHttpUrl } from "./guard.js";
import {
  acquireMonitorRunLock,
  getStoredMonitor,
  listStoredMonitors,
  updateStoredMonitor,
} from "./store.js";
import type { MonitorResult, StoredMonitor } from "../types.js";
import { performProbe } from './probes.js';
import { deliveryDue, drainNotifications, recordTransition } from './notifications.js';

export class MonitorExecutionError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "MonitorExecutionError";
  }
}

function buildRequestUrl(monitor: StoredMonitor) {
  let path = monitor.operation.path;
  const placeholders = [...path.matchAll(/\{([^{}]+)\}/g)].map(
    (match) => match[1]!,
  );
  for (const key of placeholders) {
    const value = monitor.pathParameters[key];
    if (value === undefined || value === "") {
      throw new MonitorExecutionError(
        `مقدار پارامتر مسیر «${key}» وارد نشده است.`,
      );
    }
    path = path.replaceAll(`{${key}}`, encodeURIComponent(value));
  }

  const server = monitor.serverUrl.replace(/\/+$/, "");
  let target: URL;
  try {
    target = new URL(`${server}${path.startsWith("/") ? path : `/${path}`}`);
  } catch {
    throw new MonitorExecutionError("نشانی نهایی سرویس معتبر نیست.");
  }

  for (const [name, value] of Object.entries(monitor.queryParameters)) {
    if (value !== "") target.searchParams.set(name, value);
  }
  return target;
}

export function buildCurlCommand(
  monitor: Pick<
    StoredMonitor,
    "serverUrl" | "operation" | "pathParameters" | "queryParameters" | "headers"
  >,
) {
  const target = buildRequestUrl(monitor as StoredMonitor);
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  const lines = [
    "curl --request " + quote(monitor.operation.method),
    "  --url " + quote(target.toString()),
    ...Object.entries(monitor.headers).map(
      ([name, value]) => "  --header " + quote(name + ": " + value),
    ),
  ];
  return lines.join(" " + String.fromCharCode(92, 10));
}
function statusMatches(expected: string, actual: number) {
  const normalized = expected.toLowerCase();
  if (/^[1-5]xx$/.test(normalized)) {
    return Math.floor(actual / 100) === Number(normalized[0]);
  }
  return actual === Number(expected);
}

async function performCheck(monitor: StoredMonitor): Promise<MonitorResult> {
  if (!monitorContext.getStore()?.traceContext) return executeCheck(monitor);
  const traceId = randomBytes(16).toString('hex'), spanId = randomBytes(8).toString('hex');
  const http = !monitor.probe || ['http', 'http2'].includes(monitor.probe.type);
  const headers = Object.fromEntries(Object.entries(monitor.headers).filter(([key]) => key.toLowerCase() !== 'traceparent'));
  const result = await executeCheck(http ? { ...monitor, headers: { ...headers, traceparent: `00-${traceId}-${spanId}-01` } } : monitor);
  return { ...result, traceId, spanId };
}
async function executeCheck(monitor: StoredMonitor): Promise<MonitorResult> {
  if (monitor.probe) return performProbe(monitor);
  const checkedAt = new Date().toISOString();
  const started = Date.now();
  try {
    if (!["GET", "HEAD", "OPTIONS"].includes(monitor.operation.method)) throw new MonitorExecutionError("روش درخواست مجاز نیست.");
    const target = buildRequestUrl(monitor);
    await validatePublicHttpUrl(target.toString());
    const response = await publicTransport.fetch(target, {
      method: monitor.operation.method,
      headers: monitor.headers,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(monitor.timeoutSeconds * 1000),
    });
    await response.body?.cancel().catch(() => undefined);
    const status = statusMatches(monitor.expectedStatus, response.status)
      ? "up"
      : "down";
    return {
      status,
      checkedAt,
      statusCode: response.status,
      latencyMs: Date.now() - started,
      message:
        status === "up"
          ? "پاسخ با وضعیت مورد انتظار دریافت شد."
          : `وضعیت پاسخ ${response.status} با مقدار مورد انتظار سازگار نیست.`,
    };
  } catch (error) {
    if (error instanceof MonitorExecutionError) {
      return {
        status: "down",
        checkedAt,
        statusCode: null,
        latencyMs: Date.now() - started,
        message: error.message,
      };
    }
    return {
      status: "down",
      checkedAt,
      statusCode: null,
      latencyMs: Date.now() - started,
      message: "اتصال برقرار نشد یا مهلت پاسخ به پایان رسید.",
    };
  }
}

export async function previewMonitor(
  configuration: Omit<
    StoredMonitor,
    "id" | "createdAt" | "updatedAt" | "nextRunAt" | "result"
  >,
) {
  const now = new Date().toISOString();
  const monitor: StoredMonitor = {
    ...configuration,
    id: "preview",
    createdAt: now,
    updatedAt: now,
    nextRunAt: now,
    result: null,
  };
  const runId = randomUUID();
  emitActivity({ kind: 'check.started', origin: 'preview', runId, monitor: activityMonitor(monitor) });
  const result = await performCheck(monitor);
  emitActivity({ kind: 'check.completed', origin: 'preview', runId, monitor: activityMonitor(monitor), result });
  return result;
}

export async function runStoredMonitor(id: string, force = false) {
  const release = await acquireMonitorRunLock(id);
  try {
    const monitor = await getStoredMonitor(id);
    if (!monitor) return null;
    if (!force && (!monitor.enabled || Date.parse(monitor.nextRunAt) > Date.now())) {
      if (deliveryDue(monitor)) await drainNotifications(monitor);
      return monitor;
    }

    if (monitor.enabled) {
      await updateStoredMonitor(id, (stored) => {
        stored.nextRunAt = new Date(
          Date.now() + stored.intervalSeconds * 1000,
        ).toISOString();
      });
    }

    const runId = randomUUID();
    const origin = force ? 'manual' : 'scheduled';
    emitActivity({ kind: 'check.started', origin, runId, monitor: activityMonitor(monitor) });
    const result = await performCheck(monitor);
    const updated = await updateStoredMonitor(id, (stored) => {
      recordTransition(stored, result);
      stored.result = result;
      if (stored.enabled) {
        stored.nextRunAt = new Date(
          Date.now() + stored.intervalSeconds * 1000,
        ).toISOString();
      }
    }).finally(() => {
      emitActivity({ kind: 'check.completed', origin, runId, monitor: activityMonitor(monitor), result });
    });

    if (updated) await drainNotifications(updated);
    return updated;
  } finally {
    await release();
  }
}

export async function runDueMonitors() {
  const due = (await listStoredMonitors()).filter(
    (monitor) => (monitor.enabled && Date.parse(monitor.nextRunAt) <= Date.now()) || deliveryDue(monitor),
  );
  for (let index = 0; index < due.length; index += 4) {
    await Promise.all(
      due
        .slice(index, index + 4)
        .map((monitor) => runStoredMonitor(monitor.id).catch(() => undefined)),
    );
  }
}
