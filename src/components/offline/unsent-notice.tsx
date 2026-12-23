"use client";

import Link from "next/link";
import { offlineText } from "@/i18n/offline";

const t = offlineText.unsent;

/** Algo escrito sin conexión no se pudo guardar (T6b): por ejemplo, ya no tiene acceso al mundo. Se le dice dónde copiarlo. */
export default function UnsentNotice({ count, onClose }: { count: number; onClose: () => void }) {
  return (
    <div
      role="status"
      className="wiki-float bg-wiki-canvas text-wiki-text fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 p-3 text-sm"
    >
      <p className="min-w-0 flex-1 basis-48">{t.notice(count)}</p>
      <Link href="/sin-internet" className="btn btn-sm btn-primary" onClick={onClose}>
        {t.see}
      </Link>
      <button type="button" className="btn btn-sm" onClick={onClose}>
        {t.dismiss}
      </button>
    </div>
  );
}
