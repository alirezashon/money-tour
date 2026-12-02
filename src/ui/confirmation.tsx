import { useI18n } from "./i18n";
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

type Confirmation = { title: string; description: string; details?: ReactNode; confirmLabel: string; destructive?: boolean };
export function useCriticalActionConfirmation() {
  const { t, message, dir } = useI18n();
  const [pending, setPending] = useState<Confirmation | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);
  const finish = useCallback((confirmed: boolean) => {
    resolver.current?.(confirmed); resolver.current = null; setPending(null);
  }, []);
  useEffect(() => { if (pending) dialog.current?.showModal(); else dialog.current?.close(); }, [pending]);
  useEffect(() => () => { resolver.current?.(false); }, []);
  const confirm = useCallback((options: Confirmation) => {
    resolver.current?.(false);
    return new Promise<boolean>(resolve => { resolver.current = resolve; setPending(options); });
  }, []);
  return { confirm, confirmationDialog: <dialog ref={dialog} onCancel={event => { event.preventDefault(); finish(false); }} dir={dir} className="m-auto w-[min(92vw,480px)] rounded-2xl border border-slate-200 p-6 shadow-xl backdrop:bg-slate-900/40" aria-labelledby="confirm-title">
    <h2 id="confirm-title" className="text-lg font-bold">{message(pending?.title ?? "")}</h2>
    <p className="my-4 text-sm leading-7 text-slate-600">{message(pending?.description ?? "")}</p>{pending?.details}
    <div className="flex gap-2"><button className="rounded-lg border px-4 py-2 text-sm" onClick={() => finish(false)}>{t("انصراف")}</button><button className={`rounded-lg px-4 py-2 text-sm text-white ${pending?.destructive ? 'bg-rose-700' : 'bg-violet-700'}`} onClick={() => finish(true)}>{message(pending?.confirmLabel ?? "")}</button></div>
  </dialog> };
}
