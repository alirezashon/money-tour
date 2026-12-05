import { useI18n } from "./i18n";
import { ChevronDown, Plus, ShieldCheck } from "lucide-react";
import type { MonitorOperation } from "../types";

export function isSafeMethod(method: string) {
  return method === "GET" || method === "HEAD" || method === "OPTIONS";
}

export function OperationCard({
  operation,
  selected,
  onSelect,
}: {
  operation: MonitorOperation;
  selected?: boolean;
  onSelect?: (operation: MonitorOperation) => void;
}) {
  const { t } = useI18n();
  const safe = isSafeMethod(operation.method);
  const methodStyle =
    operation.method === "GET"
      ? "bg-emerald-50 text-emerald-700"
      : operation.method === "HEAD" || operation.method === "OPTIONS"
        ? "bg-sky-50 text-sky-700"
        : "bg-slate-100 text-slate-600";

  return (
    <details className="group rounded-xl border border-slate-200 bg-white open:border-violet-200 open:shadow-sm">
      <summary className="flex cursor-pointer list-none items-start gap-3 p-3 sm:items-center">
        <span
          className={`mt-0.5 min-w-16 rounded-lg px-2 py-1 text-center font-mono text-[10px] font-black tracking-wide ${methodStyle}`}
        >
          {operation.method}
        </span>
        <span className="min-w-0 flex-1">
          <span
            dir="ltr"
            className="block text-left font-mono text-[11px] font-semibold break-all text-slate-800"
          >
            {operation.path}
          </span>
          <span className="mt-1 block text-xs leading-6 text-slate-600">
            {operation.summary || operation.operationId || t("بدون عنوان")}
          </span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            {operation.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500"
              >
                {tag}
              </span>
            ))}
            {operation.requiresAuth ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                <ShieldCheck className="size-3" /> {t("نیازمند احراز هویت")}</span>
            ) : null}
          </span>
        </span>
        <ChevronDown className="mt-1 size-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
      </summary>
      <div className="border-t border-slate-100 px-3 pt-3 pb-3">
        {operation.description ? (
          <p className="text-xs leading-6 whitespace-pre-wrap text-slate-600">
            {operation.description}
          </p>
        ) : null}
        {operation.parameters.length ? (
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-100">
            <table className="w-full min-w-[420px] text-start text-[11px]">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-2 py-2 font-semibold">{t("پارامتر")}</th>
                  <th className="px-2 py-2 font-semibold">{t("نوع")}</th>
                  <th className="px-2 py-2 font-semibold">{t("اجباری")}</th>
                  <th className="px-2 py-2 font-semibold">{t("توضیح")}</th>
                </tr>
              </thead>
              <tbody>
                {operation.parameters.map((parameter) => (
                  <tr
                    key={`${parameter.in}:${parameter.name}`}
                    className="border-t border-slate-100"
                  >
                    <td
                      dir="ltr"
                      className="px-2 py-2 text-left font-mono text-slate-800"
                    >
                      {parameter.name}{" "}
                      <span className="text-slate-400">({parameter.in})</span>
                    </td>
                    <td
                      dir="ltr"
                      className="px-2 py-2 text-left text-slate-500"
                    >
                      {parameter.type}
                    </td>
                    <td className="px-2 py-2 text-slate-500">
                      {parameter.required ? t("بله") : t("خیر")}
                    </td>
                    <td className="px-2 py-2 text-slate-500">
                      {parameter.description || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {operation.responses.length ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {operation.responses.map((response) => (
              <span
                key={response.status}
                title={response.description}
                className="rounded-md border border-slate-200 px-2 py-1 font-mono text-[10px] text-slate-600"
              >
                {response.status}
              </span>
            ))}
          </div>
        ) : null}
        {onSelect && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              aria-haspopup={safe ? "dialog" : undefined}
              disabled={!safe}
              onClick={() => onSelect(operation)}
              title={
                safe ? t("ساخت پیش‌نمایش پایش") : t("فقط عملیات خواندنی قابل اجراست")
              }
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition ${
                safe
                  ? selected
                    ? "bg-violet-100 text-violet-800"
                    : "bg-violet-700 text-white hover:bg-violet-800"
                  : "cursor-not-allowed bg-slate-100 text-slate-600"
              }`}
            >
              {safe ? (
                <Plus className="size-3.5" />
              ) : (
                <ShieldCheck className="size-3.5" />
              )}
              {safe
                ? selected
                  ? t("انتخاب‌شده")
                  : t("ساخت پایش")
                : t("فقط خواندنی‌ها")}
            </button>
          </div>
        )}
      </div>
    </details>
  );
}
