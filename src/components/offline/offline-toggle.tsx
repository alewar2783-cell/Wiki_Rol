"use client";

import { useEffect, useState } from "react";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import { es } from "@/i18n/es";
import { isOfflineOn, setOffline } from "@/lib/offline/sync";

const t = es.offline;

/** «Guardar páginas para leer sin internet» (T4): apagado por defecto, y solo para esta cuenta en este dispositivo. */
export function OfflineToggle({ account }: { account: string }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    isOfflineOn(account).then(
      (value) => current && setOn(value),
      () => {}, // sin IndexedDB: apagado
    );
    return () => {
      current = false;
    };
  }, [account]);

  const toggle = async () => {
    const next = !on;
    setBusy(true);
    try {
      await setOffline(account, next);
      setOn(next);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <div className="flex min-h-12 items-center gap-3 px-2.5 py-1.5 whitespace-normal">
      <DownloadSimpleIcon size={18} className="text-wiki-muted shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{t.toggle}</span>
        <span className="text-wiki-muted block text-[12.5px]" role={failed ? "alert" : undefined}>
          {failed ? t.failed : on ? t.hintOn : t.hintOff}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={t.toggle}
        disabled={busy}
        onClick={toggle}
        className="bg-wiki-control aria-checked:bg-wiki-accent relative h-6 w-10 shrink-0 rounded-full transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform aria-checked:after:translate-x-4"
      />
    </div>
  );
}
