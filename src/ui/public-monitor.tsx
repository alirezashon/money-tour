import { useI18n } from "./i18n";
import { appPath } from './paths';
"use client";

import { useState } from "react";

import { useQuery } from "@tanstack/react-query";
import { OperationCard } from "./operation-card";
import type { MonitorOperation, PublicMonitorStatus } from "../types";

async function read<T>(path: string): Promise<T> {
  const response = await fetch(appPath(path), { cache: "no-store" });
  if (!response.ok) throw new Error("دریافت اطلاعات ممکن نشد.");
  return (await response.json()).data as T;
}

const labels = { up: "سالم", down: "خطا", unknown: "در انتظار بررسی" };
const panel = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-6";
const action = "rounded-lg border px-3 py-2 text-xs font-bold text-violet-700";

export function PublicMonitor({ signedIn }: { signedIn: boolean }) {
  const { t, number, formatTime, dir } = useI18n();
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(18);
  const status = useQuery({
    queryKey: ["monitor-public-status"],
    queryFn: () => read<PublicMonitorStatus[]>("/api/monitor/status"),
    refetchInterval: 20_000,
  });
  const spec = useQuery({
    queryKey: ["monitor-public-spec"],
    queryFn: () =>
      read<{ operations: MonitorOperation[] }>("/api/monitor/public-spec"),
    staleTime: 300_000,
  });
  const needle = search.trim().toLowerCase();
  const operations = (spec.data?.operations ?? []).filter((op) =>
    [op.method, op.path, op.summary, ...op.tags]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );

  return (
    <main
      dir={dir}
      className="mx-auto grid w-full max-w-6xl gap-4 pb-8 text-slate-800"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black sm:text-2xl">
          {t("پایش سرویس‌های بک‌اند")}</h1>
        {!signedIn && (
          <a href={appPath()} className={action}>
            {t("مدیریت پایش‌ها")}</a>
        )}
      </header>
      <section className={panel}>
        <h2 className="mb-3 text-base font-bold">{t("وضعیت سرویس‌ها")}</h2>
        {status.isError && (
          <p role="alert">
            {t("وضعیت فعلی در دسترس نیست.")}{" "}
            <button className={action} onClick={() => void status.refetch()}>
              {t("تلاش دوباره")}</button>
          </p>
        )}
        {status.isPending && <p role="status">{t("در حال دریافت وضعیت…")}</p>}
        {status.data?.length === 0 && (
          <p className="text-sm text-slate-600">{t("هنوز پایشی ثبت نشده است.")}</p>
        )}
        <ul className="divide-y">
          {status.data?.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-3 py-3 text-sm"
            >
              <strong className="me-auto">{item.name}</strong>
              {item.checkedAt && (
                <time
                  dateTime={item.checkedAt}
                  className="text-xs text-slate-500"
                >
                  {t("آخرین بررسی")}{' '}{formatTime(item.checkedAt)}
                </time>
              )}
              {item.latencyMs !== null && (
                <span className="text-xs">
                  {t("{count} میلی‌ثانیه", { count: number(item.latencyMs) })}
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-3 py-1 font-bold">
                {item.enabled ? t(labels[item.status]) : t("متوقف")}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className={panel}>
        <h2 className="mb-3 text-base font-bold">
          {t("مستندات Swagger")}</h2>
        {spec.isError && (
          <p role="alert">
            {t("دریافت مستندات ممکن نشد.")}{" "}
            <button className={action} onClick={() => void spec.refetch()}>
              {t("تلاش دوباره")}</button>
          </p>
        )}
        {spec.isPending && <p role="status">{t("در حال دریافت مستندات…")}</p>}
        {spec.data && (
          <>
            <label className="block text-xs font-bold">
              {t("جست‌وجوی سرویس")}<input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLimit(18);
                }}
                className="mt-1 block w-full rounded-lg border p-2 text-sm"
                placeholder={t("مسیر، روش درخواست یا عنوان")}
              />
            </label>
            <p className="my-3 text-xs text-slate-500">
              {t("{count} عملیات", { count: number(operations.length) })}
            </p>
            <div className="space-y-2">
              {operations.slice(0, limit).map((op) => (
                <OperationCard key={op.method + op.path} operation={op} />
              ))}
            </div>
            {operations.length > limit && (
              <button
                onClick={() => setLimit(limit + 18)}
                className={action + " mt-3"}
              >
                {t("نمایش بیشتر")}</button>
            )}
          </>
        )}
      </section>
    </main>
  );
}
