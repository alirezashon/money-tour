import { OperatorNav, IncidentQueue, useOperatorView } from './operator-sections';
import { useI18n } from "./i18n";
import { appPath } from './paths';
import { CommandProvider, CommandDock } from './command-dock';
import { probeCriterion } from './probe-criterion';
import { ManualMonitor } from './manual-monitor';
import { MonitorSettings } from './monitor-settings';
import { useRuntime } from './runtime';
"use client";

import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleX,
  Clock3,
  Copy,
  ExternalLink,
  Globe2,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Waypoints,
  X,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCriticalActionConfirmation } from "./confirmation";
import { isSafeMethod, OperationCard } from "./operation-card";
import { useLiveMonitors } from "./use-live-monitors";
import { MonitorOverview, LiveConsole, MonitorCountdown } from "./live-dashboard";
import type {
  MonitorEvent,
  MonitorOperation,
  MonitorParameter,
  MonitorResult,
  MonitorView,
} from "../types";

const SURFACES = [
  { id: "all", label: "همهٔ APIها" },
  { id: "readable", label: "قابل پایش" },
  { id: "GET", label: "GET" },
  { id: "HEAD", label: "HEAD" },
  { id: "OPTIONS", label: "OPTIONS" },
] as const;

interface OpenApiDocument {
  sourceUrl: string;
  specUrl: string;
  title: string;
  version: string;
  description: string;
  servers: Array<{ url: string; description: string }>;
  operations: MonitorOperation[];
}

interface MonitorDraft {
  name: string;
  sourceUrl: string;
  serverUrl: string;
  operation: MonitorOperation;
  pathParameters: Record<string, string>;
  queryParameters: Record<string, string>;
  headers: Record<string, string>;
  intervalSeconds: number;
  timeoutSeconds: number;
  expectedStatus: string;
  webhookUrl: string;
  webhookSecret: string;
  webhookEvents: MonitorEvent[];
}

interface Envelope<T> {
  data: T | null;
  error: { message?: string } | null;
}

function surfaceUrl(base: string, surface: (typeof SURFACES)[number]["id"]) {
  void surface;
  return base.trim();
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(appPath(path), {
    ...init,
    cache: "no-store",
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  let envelope: Envelope<T>;
  try {
    envelope = (await response.json()) as Envelope<T>;
  } catch {
    throw new Error("پاسخ سرور قابل خواندن نیست.");
  }
  if (!response.ok || envelope.error || envelope.data === null) {
    throw new Error(envelope.error?.message || "درخواست انجام نشد.");
  }
  return envelope.data;
}

function operationMatchesSurface(operation: MonitorOperation, surface: string) {
  if (surface === "all") return true;
  if (surface === "readable") return isSafeMethod(operation.method);
  return operation.method === surface;
}

function makePathParameters(operation: MonitorOperation) {
  return Object.fromEntries(
    operation.parameters
      .filter((parameter) => parameter.in === "path")
      .map((parameter) => [parameter.name, ""]),
  );
}

function makeQueryParameters(operation: MonitorOperation) {
  return Object.fromEntries(
    operation.parameters
      .filter((parameter) => parameter.in === "query")
      .map((parameter) => [parameter.name, ""]),
  );
}

function makeCurl(draft: MonitorDraft | null) {
  if (!draft) return "ابتدا یک عملیات خواندنی را از Swagger انتخاب کنید.";
  const path = draft.operation.path.replace(
    /\{([^{}]+)\}/g,
    (_all, name: string) => {
      const value = draft.pathParameters[name];
      return value ? encodeURIComponent(value) : `{${name}}`;
    },
  );
  let base: string;
  try {
    base = draft.serverUrl.replace(/\/+$/, "");
    new URL(base);
  } catch {
    return "نشانی سرور را بررسی کنید.";
  }
  const target = new URL(`${base}${path.startsWith("/") ? path : `/${path}`}`);
  for (const [name, value] of Object.entries(draft.queryParameters)) {
    if (value) target.searchParams.set(name, value);
  }
  const headers = Object.entries(draft.headers);
  const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
  const lines = [
    `curl --request ${quote(draft.operation.method)}`,
    `  --url ${quote(target.toString())}`,
    ...headers.map(
      ([name, value]) => `  --header ${quote(`${name}: ${value}`)}`,
    ),
  ];
  return lines.join(" \\\n");
}

function statusColors(status: MonitorResult["status"]) {
  if (status === "up")
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "down") return "border-rose-200 bg-rose-50 text-rose-700";
  return "border-slate-200 bg-slate-50 text-slate-600";
}

function StatusIcon({ status }: { status: MonitorResult["status"] }) {
  if (status === "up") return <CircleCheck className="size-4" />;
  if (status === "down") return <CircleX className="size-4" />;
  return <CircleHelp className="size-4" />;
}

function ParameterInput({
  parameter,
  value,
  onChange,
}: {
  parameter: MonitorParameter;
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useI18n();
  return (
    <label className="block min-w-0">
      <span className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
        <span dir="ltr" className="font-mono">
          {parameter.name}
        </span>
        <span className="font-normal text-slate-400">
          {parameter.in}
          {parameter.required ? t(" · اجباری") : t(" · اختیاری")}
        </span>
      </span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={parameter.description || parameter.type}
        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs transition outline-none placeholder:text-slate-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
      />
    </label>
  );
}

export function MonitorWorkspace(props:{defaultDocsUrl:string}){return <CommandProvider><WorkspaceContent {...props}/></CommandProvider>;}
function WorkspaceContent({ defaultDocsUrl }: { defaultDocsUrl: string }) {
  const { t, message, number, formatTime, language, dir } = useI18n();
  const {canRun,canManage}=useRuntime();
  const view = useOperatorView();
  const creationMode = view === 'swagger-workbench' ? 'swagger' : view === 'create-monitor' ? 'manual' : null;
  const [inventorySearch,setInventorySearch] = useState('');
  const [statusFilter,setStatusFilter] = useState('all');
  const [focusId,setFocusId] = useState('');
  const [selectedIds,setSelectedIds]=useState<string[]>([]);
  const { confirm, confirmationDialog } = useCriticalActionConfirmation();
  const [docsUrl, setDocsUrl] = useState(defaultDocsUrl);
  const [surface, setSurface] =
    useState<(typeof SURFACES)[number]["id"]>("all");
  const [document, setDocument] = useState<OpenApiDocument | null>(null);
  const [monitors, setMonitors] = useState<MonitorView[]>([]);
  const live = useLiveMonitors(setMonitors);
  const [runningAll, setRunningAll] = useState(false);
  const [selectedOperation, setSelectedOperation] =
    useState<MonitorOperation | null>(null);
  const [tagFilter, setTagFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(8);
  const [loadingSpec, setLoadingSpec] = useState(false);
  const [loadingMonitors, setLoadingMonitors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [queryValues, setQueryValues] = useState<Record<string, string>>({});
  const [pathValues, setPathValues] = useState<Record<string, string>>({});
  const [serverUrl, setServerUrl] = useState("");
  const [monitorName, setMonitorName] = useState("");
  const [intervalSeconds, setIntervalSeconds] = useState("60");
  const [timeoutSeconds, setTimeoutSeconds] = useState("10");
  const [expectedStatus, setExpectedStatus] = useState("2xx");
  const [bearerToken, setBearerToken] = useState("");
  const [customHeaders, setCustomHeaders] = useState<
    Array<{ name: string; value: string }>
  >([]);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [webhookEvents, setWebhookEvents] = useState<MonitorEvent[]>([
    "failure",
    "recovery",
  ]);
  const [previewState, setPreviewState] = useState<{
    key: string;
    result: MonitorResult;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const autoLoadStarted = useRef(false);
  const specRequest = useRef<AbortController | null>(null);
  const previewRequest = useRef<AbortController | null>(null);
  const editor = useRef<HTMLDialogElement>(null);
  const [editorError, setEditorError] = useState("");

  const closeEditor = useCallback(() => {
    previewRequest.current?.abort();
    setPreviewing(false);
    setSelectedOperation(null);
    setPreviewState(null);
    setEditorError("");
    setBearerToken("");
    setCustomHeaders([]);
    setWebhookSecret("");
  }, []);

  useLayoutEffect(() => {
    const dialog = editor.current;
    if (!dialog || !selectedOperation) return;
    if (creationMode !== 'swagger') {
      closeEditor();
      return;
    }
    dialog.showModal();
    return () => dialog.close();
  }, [selectedOperation, creationMode, closeEditor]);

  useEffect(() => () => {
    autoLoadStarted.current = false;
    specRequest.current?.abort();
    previewRequest.current?.abort();
  }, []);

  const loadMonitors = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingMonitors(true);
    try {
      setMonitors(await api<MonitorView[]>("/api/monitor"));
    } catch (caught) {
      if (!quiet)
        setError(
          caught instanceof Error ? caught.message : "فهرست پایش دریافت نشد.",
        );
    } finally {
      if (!quiet) setLoadingMonitors(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void loadMonitors(), 0);
    const timer = window.setInterval(() => void loadMonitors(true), 20_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [loadMonitors]);

  const loadSpecification = useCallback(async () => {
    specRequest.current?.abort();
    const request = new AbortController();
    specRequest.current = request;
    setError("");
    setNotice("");
    setLoadingSpec(true);
    setDocument(null);
    setSelectedOperation(null);
    setPreviewState(null);
    try {
      const url = docsUrl.trim();
      const loaded = await api<OpenApiDocument>(
        `/api/monitor/spec?url=${encodeURIComponent(url)}`,
        { signal: request.signal },
      );
      if (request.signal.aborted) return;
      setDocument(loaded);
      setNotice(`قرارداد ${loaded.title} بارگذاری شد.`);
      setTagFilter("all");
      setVisibleCount(8);
    } catch (caught) {
      if (request.signal.aborted) return;
      setError(
        caught instanceof Error
          ? caught.message
          : "قرارداد Swagger دریافت نشد.",
      );
    } finally {
      if (!request.signal.aborted) setLoadingSpec(false);
    }
  }, [docsUrl]);

  useEffect(() => {
    if(creationMode!=='swagger')return;
    if (autoLoadStarted.current || !defaultDocsUrl.trim()) return;
    autoLoadStarted.current = true;
    void loadSpecification();
  }, [loadSpecification,creationMode,defaultDocsUrl]);

  const tags = useMemo(() => {
    const operations = (document?.operations ?? []).filter((operation) =>
      operationMatchesSurface(operation, surface),
    );
    return [...new Set(operations.flatMap((operation) => operation.tags))].sort(
      (a, b) => a.localeCompare(b, language),
    );
  }, [document, surface, language]);

  const filteredOperations = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return (document?.operations ?? []).filter((operation) => {
      if (!operationMatchesSurface(operation, surface)) return false;
      if (tagFilter !== "all" && !operation.tags.includes(tagFilter))
        return false;
      if (!needle) return true;
      return [
        operation.method,
        operation.path,
        operation.summary,
        operation.operationId,
        ...operation.tags,
      ]
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle);
    });
  }, [document, search, surface, tagFilter]);

  const safeCount = useMemo(
    () =>
      filteredOperations.filter((operation) => isSafeMethod(operation.method))
        .length,
    [filteredOperations],
  );

  const draft = useMemo<MonitorDraft | null>(() => {
    if (!selectedOperation || !document) return null;
    const headers: Record<string, string> = {};
    if (bearerToken.trim()) {
      headers.Authorization = `Bearer ${bearerToken.trim()}`;
    }
    for (const header of customHeaders) {
      const name = header.name.trim();
      if (name && header.value) headers[name] = header.value;
    }
    return {
      name: monitorName || selectedOperation.summary || selectedOperation.path,
      sourceUrl: document.sourceUrl,
      serverUrl,
      operation: selectedOperation,
      pathParameters: pathValues,
      queryParameters: queryValues,
      headers,
      intervalSeconds: Number(intervalSeconds),
      timeoutSeconds: Number(timeoutSeconds),
      expectedStatus,
      webhookUrl,
      webhookSecret,
      webhookEvents,
    };
  }, [
    selectedOperation,
    document,
    bearerToken,
    customHeaders,
    monitorName,
    serverUrl,
    pathValues,
    queryValues,
    intervalSeconds,
    timeoutSeconds,
    expectedStatus,
    webhookUrl,
    webhookSecret,
    webhookEvents,
  ]);

  const draftKey = JSON.stringify(draft);
  const curl = useMemo(() => makeCurl(draft), [draft]);
  const previewIsCurrent = Boolean(
    previewState && previewState.key === draftKey,
  );
  const chooseOperation = (operation: MonitorOperation) => {
    if (!document || !isSafeMethod(operation.method)) return;
    setSelectedOperation(operation);
    const server = operation.serverUrl || document.servers[0]?.url || new URL(document.sourceUrl).origin;
    setServerUrl(new URL(server, document.specUrl).href.replace(/\/$/, ""));
    setPathValues(makePathParameters(operation));
    setQueryValues(makeQueryParameters(operation));
    setMonitorName(operation.summary || operation.path);
    setBearerToken("");
    setCustomHeaders([]);
    setWebhookUrl("");
    setWebhookSecret("");
    setCopied(false);
    setEditorError("");
    setPreviewState(null);
    setNotice("");
    setError("");
  };

  const runPreview = async () => {
    if (!draft) return;
    const request = new AbortController();
    previewRequest.current = request;
    setEditorError("");
    setNotice("");
    setPreviewing(true);
    try {
      const result = await api<{ result: MonitorResult }>(
        "/api/monitor/preview",
        {
          method: "POST",
          body: JSON.stringify(draft),
          signal: request.signal,
        },
      );
      if (!request.signal.aborted) setPreviewState({ key: draftKey, result: result.result });
    } catch (caught) {
      if (!request.signal.aborted) setEditorError(
        caught instanceof Error ? caught.message : "پیش‌نمایش اجرا نشد.",
      );
    } finally {
      if (!request.signal.aborted) setPreviewing(false);
    }
  };

  const saveMonitor = async () => {
    if (!draft || !previewIsCurrent) {
      setEditorError("ابتدا پیش‌نمایش همین تنظیمات را اجرا کنید.");
      return;
    }
    if (!(await confirm({
      title: "تأیید ایجاد پایش",
      description: "این پایش ذخیره و اجرای دوره‌ای آن فعال می‌شود؛ نتیجهٔ بررسی برای مدیران ثبت خواهد شد.",
      confirmLabel: "ایجاد پایش",
    }))) return;
    setError("");
    setNotice("");
    setEditorError("");
    setSaving(true);
    try {
      const created = await api<MonitorView>("/api/monitor", {
        method: "POST",
        body: JSON.stringify(draft),
      });
      setMonitors((current) => [
        created,
        ...current.filter((monitor) => monitor.id !== created.id),
      ]);
      setNotice("پایش ذخیره شد و بررسی نخست اجرا شد.");
      closeEditor();
    } catch (caught) {
      setEditorError(
        caught instanceof Error ? caught.message : "ذخیرهٔ پایش انجام نشد.",
      );
    } finally {
      setSaving(false);
    }
  };

  const updateMonitor = async (
    monitor: MonitorView,
    action: "run" | "toggle" | "delete",
  ) => {
    if (action !== "run" && !(await confirm({
      title: action === "delete" ? "تأیید حذف پایش" : monitor.enabled ? "تأیید توقف پایش" : "تأیید فعال‌سازی پایش",
      description: action === "delete"
        ? `پایش «${monitor.name}» حذف می‌شود و بررسی دوره‌ای آن پایان می‌یابد.`
        : `وضعیت اجرای دوره‌ای پایش «${monitor.name}» تغییر می‌کند.`,
      confirmLabel: action === "delete" ? "حذف پایش" : "تغییر وضعیت پایش",
      destructive: action === "delete",
    }))) return;
    setError("");
    setNotice("");
    setBusyId(monitor.id);
    try {
      if (action === "delete") {
        await api<{ deleted: boolean }>(`/api/monitor/${monitor.id}`, {
          method: "DELETE",
        });
        setMonitors((current) =>
          current.filter((item) => item.id !== monitor.id),
        );
        setNotice("پایش حذف شد.");
      } else if (action === "toggle") {
        const updated = await api<MonitorView>(`/api/monitor/${monitor.id}`, {
          method: "PATCH",
          body: JSON.stringify({ enabled: !monitor.enabled }),
        });
        setMonitors((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
        setNotice(updated.enabled ? "پایش دوباره فعال شد." : "پایش متوقف شد.");
      } else {
        const updated = await api<MonitorView>(
          `/api/monitor/${monitor.id}/run`,
          { method: "POST" },
        );
        setMonitors((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
        setNotice("بررسی دستی انجام شد.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "عملیات انجام نشد.");
    } finally {
      setBusyId(null);
    }
  };

  const runAllMonitors = async () => {
    if(!canRun)return;
    setRunningAll(true);
    setError("");
    try {
      for (let index = 0; index < monitors.length; index += 4) {
        await Promise.all(monitors.slice(index, index + 4).map(async monitor => {
          const updated = await api<MonitorView>(`/api/monitor/${monitor.id}/run`, { method: "POST" });
          setMonitors(current => current.map(item => item.id === updated.id ? updated : item));
        }));
      }
    } catch { setError("بررسی بعضی سرویس‌ها انجام نشد؛ دوباره تلاش کنید."); }
    finally { setRunningAll(false); }
  };
  const batchAction=async(action:'run'|'pause'|'resume'|'delete')=>{
    const selected=selectedIds.filter(id=>monitors.some(item=>item.id===id));const ids=selected.length?selected:monitors.map(item=>item.id);if(!ids.length)return;
    if(action!=='run'&&!await confirm({title:t('عملیات پایش'),description:t('این عملیات روی {count} پایش اجرا می‌شود.',{count:number(ids.length)}),confirmLabel:t(action==='delete'?'حذف':action==='pause'?'توقف':'فعال‌سازی'),destructive:action==='delete'}))return;
    setRunningAll(true);setError('');try{const result=await api<{results:{id:string;ok:boolean}[]}>('/api/actions',{method:'POST',body:JSON.stringify({action,ids})});await loadMonitors(true);setSelectedIds([]);if(result.results.some(item=>!item.ok))setError('بعضی عملیات انجام نشد؛ لاگ‌ها را بررسی کنید.');else setNotice('عملیات انجام شد.');}catch(caught){setError(caught instanceof Error?caught.message:'عملیات انجام نشد.');}finally{setRunningAll(false);}
  };

  const copyCurl = async () => {
    try {
      await navigator.clipboard.writeText(curl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setError("دسترسی به کلیپ‌بورد مرورگر ممکن نشد.");
    }
  };

  const toggleWebhookEvent = (event: MonitorEvent) => {
    setWebhookEvents((current) =>
      current.includes(event)
        ? current.filter((item) => item !== event)
        : [...current, event],
    );
  };

  const visibleMonitors = monitors.filter(m =>
    (!focusId || m.id === focusId) && m.name.toLocaleLowerCase().includes(inventorySearch.trim().toLocaleLowerCase()) &&
    (statusFilter === 'all' || (m.enabled ? m.result?.status ?? 'unknown' : 'paused') === statusFilter));
  function inspectMonitor(id:string) {
    setFocusId(id); setStatusFilter('all'); setInventorySearch(''); window.location.hash='monitors';
  }
  return (
    <main
      dir={dir}
      className="monitor-workspace mx-auto flex w-full max-w-[1500px] min-w-0 flex-col gap-5 pb-10 text-start"
    >
      <OperatorNav view={view}/>
      <div className="operator-body">
      {view === 'overview' && <><MonitorOverview monitors={monitors} {...live} /><IncidentQueue monitors={monitors} synced={live.lastSync !== null} onInspect={inspectMonitor}/></>}

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-6 text-rose-800"
        >
          <AlertTriangle className="mt-1 size-4 shrink-0" />{" "}
          <span>{message(error)}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="ms-auto rounded p-1 hover:bg-rose-100"
            aria-label={t("بستن پیام خطا")}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}
      {notice ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"
        >
          <Check className="size-4 shrink-0" /> {message(notice)}
          <button
            type="button"
            onClick={() => setNotice("")}
            className="ms-auto rounded p-1 hover:bg-emerald-100"
            aria-label={t("بستن پیام")}
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {view === 'live-console' && <LiveConsole monitors={monitors} {...live} onRunAll={() => void runAllMonitors()} runningAll={runningAll} />}
      <section hidden={view !== 'monitors'} id="monitors" className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-5">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
              <Clock3 className="size-4 text-violet-700" /> {t("پایش‌های ثبت‌شده")}</h2>
            <p className="mt-1 text-[10px] text-slate-500">
              {t("بررسی‌ها طبق بازهٔ هر سرویس انجام می‌شوند؛ در این صفحه می‌توانید اجرای دستی یا توقف را هم انجام دهید.")}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadMonitors()}
            disabled={loadingMonitors}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-[10px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            {loadingMonitors ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}{" "}
            {t("تازه‌سازی")}</button>
        </div>
        <div className="inventory-filter">
          <input type="search" aria-label={t('جست‌وجوی پایش')} placeholder={t('جست‌وجوی پایش')} value={inventorySearch} onChange={e=>{setInventorySearch(e.target.value);setFocusId('')}}/>
          <select aria-label={t('وضعیت')} value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setFocusId('')}}>
          {Object.entries({all:'همه',down:'نیازمند بررسی',up:'سرویس‌های سالم',paused:'متوقف',unknown:'در انتظار نتیجه'}).map(([key,label])=><option key={key} value={key}>{t(label)}</option>)}</select>
          <span>{number(visibleMonitors.length)} / {number(monitors.length)}</span>
          {(focusId || inventorySearch || statusFilter!=='all') && <button onClick={()=>{setFocusId('');setInventorySearch('');setStatusFilter('all')}}>{t('پاک کردن فیلترها')}</button>}
        </div>
        {!visibleMonitors.length ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <CircleHelp className="size-7 text-slate-300" />
            <p className="mt-2 text-xs font-bold text-slate-700">
              {t(monitors.length ? "پایشی با این فیلتر پیدا نشد." : "هنوز پایشی ذخیره نشده است")}</p>
            <p className="mt-1 text-[10px] text-slate-500">
              {t("یک عملیات را انتخاب کنید، پیش‌نمایش بگیرید و ذخیره کنید.")}</p>
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:p-5 lg:grid-cols-2 2xl:grid-cols-3">
            {visibleMonitors.map((monitor) => (
              <article
                key={monitor.id}
                data-state={monitor.enabled ? monitor.result?.status ?? "unknown" : "paused"}
                data-running={live.activeChecks.some(check => check.monitor.id === monitor.id)}
                className="monitor-tile min-w-0 rounded-xl border border-slate-200 p-3.5 transition hover:border-slate-300"
              >
                <div className="flex items-start gap-2">
                  <input type="checkbox" className="monitor-selector" aria-label={t('انتخاب {name}',{name:monitor.name})} checked={selectedIds.includes(monitor.id)} onChange={event=>setSelectedIds(current=>event.target.checked?[...current,monitor.id]:current.filter(id=>id!==monitor.id))}/>
                  <span
                    className={`mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg border ${statusColors(monitor.result?.status ?? "unknown")}`}
                  >
                    <StatusIcon status={monitor.result?.status ?? "unknown"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-xs font-black text-slate-800">
                        {monitor.name}
                      </h3>
                      {!monitor.enabled ? (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-500">
                          {t("متوقف")}</span>
                      ) : null}
                    </div>
                    <div
                      dir="ltr"
                      className="mt-1 flex items-start gap-1 text-left font-mono text-[10px] text-slate-500"
                    >
                      <span className="shrink-0 font-bold text-emerald-700">
                        {monitor.operation.method}
                      </span>
                      <span className="break-all">
                        {monitor.operation.path}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-1 text-[9px] font-bold ${statusColors(monitor.result?.status ?? "unknown")}`}
                  >
                    {monitor.result?.status === "up"
                      ? t("سالم")
                      : monitor.result?.status === "down"
                        ? t("خطا")
                        : t("در انتظار")}
                  </span>
                </div>
                <MonitorCountdown monitor={monitor} now={live.now} running={live.activeChecks.some(check => check.monitor.id === monitor.id)} />
                <div className="monitor-facts mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-slate-50 px-3 py-2 text-[10px]">
                  <Info
                    label={t("فاصلهٔ بررسی")}
                    value={t("{count} ثانیه", { count: number(monitor.intervalSeconds) })}
                  />
                  <Info
                    label={t("زمان پاسخ")}
                    value={
                      monitor.result?.latencyMs === null ||
                      monitor.result?.latencyMs === undefined
                        ? "—"
                        : `${number(monitor.result.latencyMs)} ms`
                    }
                  />
                  {(!monitor.probeType || monitor.probeType === "http" || monitor.probeType === "http2") && <Info
                    label={t("کد پاسخ")}
                    value={
                      monitor.result?.statusCode === null ||
                      monitor.result?.statusCode === undefined
                        ? "—"
                        : `HTTP ${monitor.result.statusCode}`
                    }
                  />}
                  <Info
                    label={t("آخرین بررسی")}
                    value={formatTime(monitor.result?.checkedAt)}
                  />
                  <Info
                    label={t("بررسی بعدی")}
                    value={
                      monitor.enabled ? formatTime(monitor.nextRunAt) : t("متوقف")
                    }
                  />
                </div>
                {monitor.result?.metrics&&<div className="probe-metrics">{Object.entries(monitor.result.metrics).map(([key,value])=><span key={key}><code>{key}</code><strong><bdi>{number(value)}</bdi></strong></span>)}</div>}
                {monitor.result?.message ? (
                  <p className="mt-2 line-clamp-2 text-[10px] leading-5 text-slate-500">
                    {message(monitor.result.message)}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-1.5 text-[9px] text-slate-400">
                    {monitor.hasCredentials ? (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-1">
                        <ShieldCheck className="size-3" /> {t("سرآیند امن")}</span>
                    ) : null}
                    {monitor.hasWebhook ? (
                      <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-1">
                        <ArrowUpRight className="size-3" /> {t("وب‌هوک")}</span>
                    ) : null}
                    <span className="probe-criterion">{probeCriterion(monitor, t, number)}</span>
                  </div>
                  <div className="flex gap-1">
                    <MonitorAction
                      label={t("بررسی اکنون")}
                      disabled={busyId === monitor.id || !canRun}
                      onClick={() => void updateMonitor(monitor, "run")}
                    >
                      <Activity className="size-3.5" />
                    </MonitorAction>
                    <MonitorAction
                      label={monitor.enabled ? t("توقف") : t("فعال‌سازی")}
                      disabled={busyId === monitor.id || !canManage}
                      onClick={() => void updateMonitor(monitor, "toggle")}
                    >
                      {monitor.enabled ? (
                        <Pause className="size-3.5" />
                      ) : (
                        <Play className="size-3.5" />
                      )}
                    </MonitorAction>
                    <MonitorAction
                      label={t("حذف")}
                      disabled={busyId === monitor.id || !canManage}
                      danger
                      onClick={() => void updateMonitor(monitor, "delete")}
                    >
                      <Trash2 className="size-3.5" />
                    </MonitorAction>
                  </div>
                </div>
                {canManage&&<MonitorSettings monitor={monitor} onSaved={updated=>setMonitors(current=>current.map(item=>item.id===updated.id?updated:item))}/>}
              </article>
            ))}
          </div>
        )}
      </section>

      <ManualMonitor active={creationMode==='manual'} onCreated={monitor=>setMonitors(current=>[monitor,...current.filter(item=>item.id!==monitor.id)])}/>
      <div hidden={creationMode!=='swagger'} className="swagger-builder-wrap"><div id="swagger-workbench" className="min-w-0">
        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-black text-slate-900">
                  <Globe2 className="size-4 text-violet-700" /> {t("مرورگر Swagger")}</h2>
                <p className="mt-1 text-[11px] leading-6 text-slate-500">
                  {t("گروه API را انتخاب کنید و مستندات هر عملیات، پارامترها و پاسخ‌ها را باز کنید.")}</p>
              </div>
              {document ? (
                <a
                  href={surfaceUrl(docsUrl, surface)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-[11px] font-semibold text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
                >
                  {t("Swagger اصلی")}<ExternalLink className="size-3.5" />
                </a>
              ) : null}
            </div>
            <div className="swagger-source-controls mt-4">
              <label className="block min-w-0">
                <span className="mb-1 block text-[10px] font-bold text-slate-500">
                  {t("نشانی Swagger (قابل تغییر)")}</span>
                <input
                  value={docsUrl}
                  onChange={(event) => {
                    specRequest.current?.abort();
                    setLoadingSpec(false);
                    setDocsUrl(event.target.value);
                    setDocument(null);
                    setSelectedOperation(null);
                    setPreviewState(null);
                  }}
                  dir="ltr"
                  spellCheck={false}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-left font-mono text-[10px] text-slate-700 outline-none focus:border-violet-400 focus:bg-white"
                  aria-label={t("نشانی مستندات Swagger")}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-bold text-slate-500">
                  {t("نمایش عملیات")}</span>
                <select
                  value={surface}
                  onChange={(event) => {
                    setSurface(
                      event.target.value as (typeof SURFACES)[number]["id"],
                    );
                    setTagFilter("all");
                    setVisibleCount(8);
                  }}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-400"
                >
                  {SURFACES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {t(item.label)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => void loadSpecification()}
                disabled={loadingSpec || !docsUrl.trim()}
                className="mt-auto inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-violet-700 px-4 text-xs font-bold text-white transition hover:bg-violet-800 disabled:cursor-wait disabled:opacity-60"
              >
                {loadingSpec ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                {loadingSpec ? t("در حال دریافت") : t("بازکردن Swagger")}
              </button>
            </div>
            {document ? (
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-[10px] text-slate-500">
                <span className="font-bold text-slate-700">
                  {document.title}
                </span>
                {document.version ? <span>{t("نسخه")}{' '}<bdi>{document.version}</bdi></span> : null}
                <span>
                  {t("{count} عملیات در این فیلتر", { count: number(filteredOperations.length) })}
                </span>
                <span>{t("{count} قابل پایش", { count: number(safeCount) })}</span>
                <span dir="ltr" className="truncate font-mono">
                  {document.specUrl}
                </span>
              </div>
            ) : null}
          </div>

          {document ? (
            <div className="p-4 sm:p-5">
              <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_230px]">
                <label className="relative block">
                  <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setVisibleCount(8);
                    }}
                    placeholder={t("جست‌وجو با مسیر، عملیات یا عنوان")}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white ps-9 pe-3 text-xs outline-none focus:border-violet-400"
                  />
                </label>
                <select
                  value={tagFilter}
                  onChange={(event) => {
                    setTagFilter(event.target.value);
                    setVisibleCount(8);
                  }}
                  className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-400"
                  aria-label={t("فیلتر گروه سرویس")}
                >
                  <option value="all">{t("همهٔ گروه‌های سرویس")}</option>
                  {tags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                {filteredOperations
                  .slice(0, visibleCount)
                  .map((operation, index) => (
                    <OperationCard
                      key={`${operation.method}:${operation.path}:${operation.operationId}:${index}`}
                      operation={operation}
                      selected={selectedOperation === operation}
                      onSelect={chooseOperation}
                    />
                  ))}
                {!filteredOperations.length ? (
                  <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-500">
                    {t("عملیاتی با این فیلتر پیدا نشد.")}</div>
                ) : null}
                {visibleCount < filteredOperations.length ? (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((current) => current + 18)}
                    className="w-full rounded-lg border border-slate-200 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                  >
                    {t("نمایش عملیات بیشتر ({count} مورد)", { count: number(filteredOperations.length - visibleCount) })}
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center px-5 text-center">
              {loadingSpec ? (
                <LoaderCircle className="size-8 animate-spin text-violet-600" />
              ) : (
                <Waypoints className="size-8 text-slate-300" />
              )}
              <p className="mt-3 text-sm font-bold text-slate-700">
                {loadingSpec
                  ? t("در حال خواندن قرارداد OpenAPI")
                  : t("Swagger را برای مرور عملیات باز کنید")}
              </p>
              <p className="mt-1 max-w-lg text-[11px] leading-6 text-slate-500">
                {t("عملیات فقط‌خواندنی برای ساخت پایش فعال می‌شوند. عملیات تغییردهنده صرفاً برای مرور توضیحات نمایش داده می‌شوند.")}</p>
            </div>
          )}
        </section>

        <dialog
          ref={editor}
          id="monitor-builder"
          aria-labelledby="swagger-setup-title"
          className="swagger-setup rounded-2xl border border-slate-200 bg-white"
          onCancel={event => { event.preventDefault(); if (!saving) closeEditor(); }}
        >
          {selectedOperation && draft && <>
          <header className="swagger-setup-header border-b border-slate-100 p-4">
            <h2 id="swagger-setup-title" className="flex items-center gap-2 text-sm font-black text-slate-900">
              <Activity className="size-4 text-violet-700" /> {t("تنظیم پایش")}</h2>
            <button type="button" className="swagger-close" onClick={closeEditor} disabled={saving} aria-label={t("انصراف")}><X size={18}/></button>
          </header>
          <div className="swagger-setup-body space-y-4 p-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-emerald-100 px-2 py-1 font-mono text-[10px] font-black text-emerald-800">
                    {selectedOperation.method}
                  </span>
                  <span
                    dir="ltr"
                    className="min-w-0 text-left font-mono text-[10px] font-semibold break-all text-slate-700"
                  >
                    {selectedOperation.path}
                  </span>
                </div>
                <p className="mt-2 text-[11px] leading-5 text-slate-600">
                  {selectedOperation.summary}
                </p>
              </div>
              <div className="swagger-setup-fields">
                <Field label={t("نام پایش")}>
                  <input
                    value={monitorName}
                    onChange={(event) => setMonitorName(event.target.value)}
                    maxLength={120}
                    className="field-input"
                  />
                </Field>
                <Field label={t("سرور API (قابل تغییر)")}>
                  <input
                    value={serverUrl}
                    onChange={(event) => setServerUrl(event.target.value)}
                    dir="ltr"
                    className="field-input text-left font-mono"
                  />
                </Field>
              </div>

              {[
                ...selectedOperation.parameters.filter(
                  (parameter) => parameter.in === "path",
                ),
                ...selectedOperation.parameters.filter(
                  (parameter) => parameter.in === "query",
                ),
              ].length ? (
                <div className="space-y-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <div className="flex items-center gap-2 text-[11px] font-bold text-slate-700">
                    <Waypoints className="size-3.5 text-slate-400" /> {t("پارامترهای مستندات")}</div>
                  {selectedOperation.parameters
                    .filter(
                      (parameter) =>
                        parameter.in === "path" || parameter.in === "query",
                    )
                    .map((parameter) => (
                      <ParameterInput
                        key={`${parameter.in}:${parameter.name}`}
                        parameter={parameter}
                        value={
                          (parameter.in === "path" ? pathValues : queryValues)[
                            parameter.name
                          ] ?? ""
                        }
                        onChange={(value) => {
                          setPreviewState(null);
                          if (parameter.in === "path")
                            setPathValues((current) => ({
                              ...current,
                              [parameter.name]: value,
                            }));
                          else
                            setQueryValues((current) => ({
                              ...current,
                              [parameter.name]: value,
                            }));
                        }}
                      />
                    ))}
                </div>
              ) : null}

              <div className="space-y-3 rounded-xl border border-slate-100 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-700">
                      {t("احراز هویت و سرآیندها")}</p>
                    <p className="mt-0.5 text-[10px] leading-5 text-slate-500">
                      {t("مقادیر حساس فقط در مخزن رمزگذاری‌شدهٔ سرور نگهداری می‌شوند.")}</p>
                  </div>
                  <ShieldCheck className="size-4 shrink-0 text-emerald-600" />
                </div>
                <Field label={t("توکن Bearer (اختیاری)")}>
                  <input
                    value={bearerToken}
                    onChange={(event) => {
                      setBearerToken(event.target.value);
                      setPreviewState(null);
                    }}
                    type="password"
                    autoComplete="new-password"
                    dir="ltr"
                    placeholder={t("توکن کاربرِ مخصوص سرویس")}
                    className="field-input text-left font-mono"
                  />
                </Field>
                {customHeaders.map((header, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_32px] gap-2"
                  >
                    <input
                      value={header.name}
                      onChange={(event) =>
                        setCustomHeaders((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, name: event.target.value }
                              : item,
                          ),
                        )
                      }
                      placeholder={t("نام سرآیند")}
                      dir="ltr"
                      className="field-input text-left font-mono"
                    />
                    <input
                      value={header.value}
                      onChange={(event) => {
                        setPreviewState(null);
                        setCustomHeaders((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, value: event.target.value }
                              : item,
                          ),
                        );
                      }}
                      placeholder={t("مقدار")}
                      type="password"
                      autoComplete="new-password"
                      dir="ltr"
                      className="field-input text-left font-mono"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCustomHeaders((current) =>
                          current.filter(
                            (_item, itemIndex) => itemIndex !== index,
                          ),
                        )
                      }
                      className="inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={t("حذف سرآیند")}
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setCustomHeaders((current) => [
                      ...current,
                      { name: "", value: "" },
                    ])
                  }
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-700 hover:text-violet-900"
                >
                  <Plus className="size-3.5" /> {t("افزودن سرآیند سفارشی")}</button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Field label={t("بازه (ثانیه)")}>
                  <input
                    type="number"
                    min={30}
                    max={86400}
                    value={intervalSeconds}
                    onChange={(event) => {
                      setIntervalSeconds(event.target.value);
                      setPreviewState(null);
                    }}
                    className="field-input"
                  />
                </Field>
                <Field label={t("مهلت (ثانیه)")}>
                  <input
                    type="number"
                    min={3}
                    max={30}
                    value={timeoutSeconds}
                    onChange={(event) => {
                      setTimeoutSeconds(event.target.value);
                      setPreviewState(null);
                    }}
                    className="field-input"
                  />
                </Field>
                <Field label={t("پاسخ مورد انتظار")}>
                  <input
                    value={expectedStatus}
                    onChange={(event) => {
                      setExpectedStatus(event.target.value);
                      setPreviewState(null);
                    }}
                    placeholder="2xx"
                    className="field-input text-center font-mono"
                  />
                </Field>
              </div>
              <p className="-mt-2 text-[10px] leading-5 text-slate-400">
                {t("فاصلهٔ مجاز ۳۰ ثانیه تا ۲۴ ساعت است. نمونهٔ پاسخ قابل قبول:")}{" "}
                <span dir="ltr" className="font-mono">
                  200
                </span>{" "}
                {t("یا")}{" "}
                <span dir="ltr" className="font-mono">
                  2xx
                </span>
                .
              </p>

              <details className="rounded-xl border border-slate-100 p-3">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-bold text-slate-700">
                  {t("وب‌هوک برای خطا و بازیابی")}{" "}
                  <ChevronDown className="size-3.5 text-slate-400" />
                </summary>
                <div className="mt-3 space-y-3">
                  <Field label={t("نشانی وب‌هوک (اختیاری)")}>
                    <input
                      value={webhookUrl}
                      onChange={(event) => {
                        setWebhookUrl(event.target.value);
                        setPreviewState(null);
                      }}
                      dir="ltr"
                      placeholder="https://example.com/webhook"
                      className="field-input text-left font-mono"
                    />
                  </Field>
                  <Field label={t("کلید امضای HMAC (اختیاری)")}>
                    <input
                      value={webhookSecret}
                      onChange={(event) => {
                        setWebhookSecret(event.target.value);
                        setPreviewState(null);
                      }}
                      type="password"
                      autoComplete="new-password"
                      dir="ltr"
                      className="field-input text-left font-mono"
                    />
                  </Field>
                  <div className="flex flex-wrap gap-3">
                    <WebhookChoice
                      checked={webhookEvents.includes("failure")}
                      onChange={() => toggleWebhookEvent("failure")}
                      label={t("افت سرویس")}
                    />
                    <WebhookChoice
                      checked={webhookEvents.includes("recovery")}
                      onChange={() => toggleWebhookEvent("recovery")}
                      label={t("بازیابی سرویس")}
                    />
                  </div>
                  <p className="text-[10px] leading-5 text-slate-400">
                    {t("وب‌هوک فقط هنگام تغییر وضعیت ارسال می‌شود. مقصدهای شبکهٔ خصوصی پذیرفته نمی‌شوند.")}</p>
                </div>
              </details>

              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
                  <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300">
                    <Activity className="size-3.5 text-emerald-400" /> {t("پیش‌نمایش cURL")}</div>
                  <button
                    type="button"
                    onClick={() => void copyCurl()}
                    disabled={!isSafeMethod(selectedOperation.method)}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-white/10 disabled:opacity-40"
                  >
                    {copied ? (
                      <Check className="size-3" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    {copied ? t("کپی شد") : t("کپی")}
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="max-h-44 overflow-auto p-3 text-left font-mono text-[10px] leading-6 break-all whitespace-pre-wrap text-emerald-200"
                >
                  {message(curl)}
                </pre>
              </div>

              {previewState && previewIsCurrent ? (
                <div
                  className={`flex items-start gap-2 rounded-xl border p-3 text-xs ${statusColors(previewState.result.status)}`}
                >
                  <StatusIcon status={previewState.result.status} />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{message(previewState.result.message)}</p>
                    <p className="mt-1 text-[10px] opacity-80">
                      {previewState.result.statusCode
                        ? `HTTP ${previewState.result.statusCode}`
                        : t("بدون کد پاسخ")}
                      {previewState.result.latencyMs !== null
                        ? ` · ${t("{count} میلی‌ثانیه", { count: number(previewState.result.latencyMs) })}`
                        : ""}
                    </p>
                  </div>
                </div>
              ) : null}

          </div>
          <footer className="swagger-setup-footer border-t border-slate-100 p-4">
              {editorError && <p role="alert" className="suite-error">{message(editorError)}</p>}
              <div className="swagger-setup-actions">
                <button
                  type="button"
                  onClick={() => void runPreview()}
                  disabled={previewing || saving || !canRun}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-violet-200 bg-violet-50 text-xs font-bold text-violet-800 hover:bg-violet-100 disabled:opacity-60"
                >
                  {previewing ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Activity className="size-4" />
                  )}
                  {previewing ? t("در حال بررسی") : t("اجرای پیش‌نمایش")}
                </button>
                <button
                  type="button"
                  onClick={() => void saveMonitor()}
                  disabled={!previewIsCurrent || saving || previewing || !canManage}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 text-xs font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Check className="size-4" />
                  )}
                  {saving ? t("در حال ذخیره") : t("ذخیره و شروع")}
                </button>
              </div>
          </footer>
          </>}
        </dialog>
      </div></div>


      </div>
      {confirmationDialog}
      <CommandDock count={selectedIds.filter(id=>monitors.some(item=>item.id===id)).length} total={monitors.length} busy={runningAll||Boolean(busyId)} onAction={action=>void batchAction(action)} onClear={()=>setSelectedIds([])}/>
    </main>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-bold text-slate-500">
        {label}
      </span>
      {children}
    </label>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="shrink-0 text-slate-400">{label}</span>
      <bdi className="monitor-fact-value font-semibold text-slate-600">{value}</bdi>
    </div>
  );
}

function MonitorAction({
  label,
  onClick,
  disabled,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex size-8 items-center justify-center rounded-lg border transition disabled:cursor-wait disabled:opacity-50 ${danger ? "border-rose-100 text-rose-600 hover:bg-rose-50" : "border-slate-200 text-slate-500 hover:border-violet-200 hover:bg-violet-50 hover:text-violet-700"}`}
    >
      {disabled ? <LoaderCircle className="size-3.5 animate-spin" /> : children}
    </button>
  );
}

function WebhookChoice({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[10px] text-slate-600">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="size-3.5 accent-violet-700"
      />
      {label}
    </label>
  );
}
