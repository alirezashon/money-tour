import { validatePublicHttpUrl } from "./guard.js";
import { parsePolicy } from './notification-policy.js';
import { validateProbeMonitor } from './probe-validation.js';
import {
  MONITOR_METHODS,
  type MonitorEvent,
  type MonitorOperation,
  type MonitorParameter,
  type StoredMonitor,
} from "../types.js";

export class MonitorValidationError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "MonitorValidationError";
  }
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function text(
  value: unknown,
  label: string,
  maxLength: number,
  required = false,
) {
  if (typeof value !== "string") {
    if (required)
      throw new MonitorValidationError(`مقدار «${label}» لازم است.`);
    return "";
  }
  const normalized = value.trim();
  if (required && !normalized) {
    throw new MonitorValidationError(`مقدار «${label}» لازم است.`);
  }
  if (normalized.length > maxLength) {
    throw new MonitorValidationError(`مقدار «${label}» بیش از حد طولانی است.`);
  }
  return normalized;
}

function parameterMap(value: unknown, label: string) {
  const input = record(value);
  const output: Record<string, string> = {};
  for (const [key, raw] of Object.entries(input)) {
    if (!/^[a-zA-Z0-9_.-]{1,120}$/.test(key) || typeof raw !== "string") {
      throw new MonitorValidationError(`پارامترهای ${label} معتبر نیستند.`);
    }
    if (raw.length > 1000 || /[\r\n\0]/.test(raw)) {
      throw new MonitorValidationError(
        `مقدار یکی از پارامترهای ${label} معتبر نیست.`,
      );
    }
    output[key] = raw;
  }
  return output;
}

const blockedHeaders = new Set([
  "connection",
  "content-length",
  "cookie",
  "host",
  "origin",
  "proxy-authorization",
  "referer",
  "set-cookie",
  "transfer-encoding",
  "upgrade",
  "x-forwarded-method",
  "x-http-method",
  "x-http-method-override",
  "x-method-override",
  "x-original-method",
]);

export function headerMap(value: unknown) {
  const input = record(value);
  const output: Record<string, string> = {};
  if (Object.keys(input).length > 24) {
    throw new MonitorValidationError("حداکثر ۲۴ سرآیند اختصاصی می‌توان افزود.");
  }
  for (const [name, raw] of Object.entries(input)) {
    const normalized = name.trim();
    if (
      !/^[a-zA-Z0-9!#$%&'*+.^_`|~-]{1,64}$/.test(normalized) ||
      blockedHeaders.has(normalized.toLowerCase()) ||
      normalized.toLowerCase().startsWith("proxy-") ||
      normalized.toLowerCase().startsWith("sec-") ||
      typeof raw !== "string" ||
      raw.length > 8000 ||
      /[\r\n\0]/.test(raw)
    ) {
      throw new MonitorValidationError(
        "نام یا مقدار یکی از سرآیندها مجاز نیست.",
      );
    }
    if (
      Object.keys(output).some(
        (key) => key.toLowerCase() === normalized.toLowerCase(),
      )
    ) {
      throw new MonitorValidationError("نام سرآیندها نباید تکراری باشد.");
    }
    output[normalized] = raw;
  }
  return output;
}

function parseOperation(value: unknown): MonitorOperation {
  const operation = record(value);
  const method = text(operation.method, "روش درخواست", 8, true).toUpperCase();
  if (!MONITOR_METHODS.some((supported) => supported === method)) {
    throw new MonitorValidationError(
      "برای جلوگیری از اجرای عملیات تغییردهنده، فقط GET، HEAD و OPTIONS قابل پایش هستند.",
    );
  }

  const path = text(operation.path, "مسیر سرویس", 1000, true);
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[?#\\\0\r\n]/.test(path) ||
    path.split("/").some((segment) => segment === "..") ||
    !/^\/[A-Za-z0-9._~!$&'()*+,;=:@%\/{}-]*$/.test(path)
  ) {
    throw new MonitorValidationError("مسیر عملیات OpenAPI معتبر نیست.");
  }

  const parameters = Array.isArray(operation.parameters)
    ? operation.parameters.flatMap<MonitorParameter>((item) => {
        const parameter = record(item);
        const name = text(parameter.name, "نام پارامتر", 120, true);
        const location = parameter.in;
        if (
          location !== "path" &&
          location !== "query" &&
          location !== "header" &&
          location !== "cookie"
        ) {
          return [];
        }
        return [
          {
            name,
            in: location,
            required: Boolean(parameter.required) || location === "path",
            description: text(parameter.description, "توضیح پارامتر", 1000),
            type: text(parameter.type, "نوع پارامتر", 80) || "string",
          },
        ];
      })
    : [];

  const tags = Array.isArray(operation.tags)
    ? operation.tags
        .flatMap((tag) => (typeof tag === "string" ? [tag.slice(0, 120)] : []))
        .slice(0, 8)
    : [];
  return {
    method,
    path,
    summary: text(operation.summary, "عنوان سرویس", 240),
    operationId: text(operation.operationId, "شناسه سرویس", 240),
    tags,
    description: text(operation.description, "توضیح سرویس", 3000),
    parameters,
    responses: [],
    requiresAuth: Boolean(operation.requiresAuth),
  };
}

export async function validateMonitorConfiguration(value: unknown) {
  const input = record(value);
  const policy = input.notificationPolicy === undefined ? {} : { notificationPolicy: parsePolicy(input.notificationPolicy) };
  if (input.probe) return { ...await validateProbeMonitor(input), ...policy };
  const operation = parseOperation(input.operation);
  const name =
    text(input.name, "نام پایش", 120) || operation.summary || operation.path;
  const sourceUrl = text(input.sourceUrl, "نشانی Swagger", 2000, true);
  const serverUrl = text(input.serverUrl, "نشانی سرور", 2000, true);
  const source = await validatePublicHttpUrl(sourceUrl);
  if (source.search || source.hash) {
    throw new MonitorValidationError(
      "نشانی Swagger نباید query یا fragment داشته باشد.",
    );
  }
  const server = await validatePublicHttpUrl(serverUrl);
  if (server.search || server.hash) {
    throw new MonitorValidationError(
      "نشانی سرور نباید query یا fragment داشته باشد.",
    );
  }

  const pathParameters = parameterMap(input.pathParameters, "مسیر");
  const queryParameters = parameterMap(input.queryParameters, "query");
  const headers = headerMap(input.headers);
  const pathNames = [...operation.path.matchAll(/\{([^{}]+)\}/g)].map(
    (match) => match[1]!,
  );
  const queryNames = operation.parameters
    .filter((parameter) => parameter.in === "query")
    .map((parameter) => parameter.name);
  if (
    Object.keys(pathParameters).some((name) => !pathNames.includes(name)) ||
    Object.keys(queryParameters).some((name) => !queryNames.includes(name))
  ) {
    throw new MonitorValidationError(
      "پارامتر واردشده در قرارداد این عملیات وجود ندارد.",
    );
  }
  for (const name of pathNames) {
    if (!pathParameters[name]) {
      throw new MonitorValidationError(
        `مقدار پارامتر مسیر «${name}» وارد نشده است.`,
      );
    }
  }

  for (const parameter of operation.parameters) {
    if (!parameter.required) continue;
    if (parameter.in === "query" && !queryParameters[parameter.name]) {
      throw new MonitorValidationError(
        `مقدار پارامتر query «${parameter.name}» وارد نشده است.`,
      );
    }
    if (
      parameter.in === "header" &&
      !Object.keys(headers).some(
        (header) => header.toLowerCase() === parameter.name.toLowerCase(),
      )
    ) {
      throw new MonitorValidationError(
        `سرآیند «${parameter.name}» برای این سرویس لازم است.`,
      );
    }
    if (parameter.in === "cookie") {
      throw new MonitorValidationError(
        "پایش با پارامترهای cookie در این نسخه پشتیبانی نمی‌شود.",
      );
    }
  }

  const intervalSeconds = Number(input.intervalSeconds ?? 60);
  if (
    !Number.isInteger(intervalSeconds) ||
    intervalSeconds < 30 ||
    intervalSeconds > 86_400
  ) {
    throw new MonitorValidationError(
      "بازهٔ پایش باید بین ۳۰ ثانیه تا ۲۴ ساعت باشد.",
    );
  }
  const timeoutSeconds = Number(input.timeoutSeconds ?? 10);
  if (
    !Number.isInteger(timeoutSeconds) ||
    timeoutSeconds < 3 ||
    timeoutSeconds > 30
  ) {
    throw new MonitorValidationError("مهلت پاسخ باید بین ۳ تا ۳۰ ثانیه باشد.");
  }
  const expectedStatus =
    text(input.expectedStatus, "وضعیت مورد انتظار", 3) || "2xx";
  if (!/^(?:[1-5]\d\d|[1-5]xx)$/i.test(expectedStatus)) {
    throw new MonitorValidationError(
      "وضعیت مورد انتظار باید مانند ۲۰۰ یا ۲xx باشد.",
    );
  }

  const webhookUrl = text(input.webhookUrl, "نشانی وب‌هوک", 2000);
  if (webhookUrl) await validatePublicHttpUrl(webhookUrl);
  const webhookSecret = text(input.webhookSecret, "کلید امضای وب‌هوک", 500);
  const webhookEvents: MonitorEvent[] = Array.isArray(input.webhookEvents)
    ? input.webhookEvents.filter(
        (event): event is MonitorEvent =>
          event === "failure" || event === "recovery",
      )
    : ["failure", "recovery"];

  return {
    ...policy,
    name,
    sourceUrl: source.toString().replace(/\/$/, ""),
    serverUrl: server.toString().replace(/\/$/, ""),
    operation,
    pathParameters,
    queryParameters,
    headers,
    intervalSeconds,
    timeoutSeconds,
    expectedStatus,
    webhookUrl,
    webhookSecret,
    webhookEvents: [...new Set(webhookEvents)],
    enabled: true,
  } satisfies Omit<
    StoredMonitor,
    "id" | "createdAt" | "updatedAt" | "nextRunAt" | "result"
  >;
}
