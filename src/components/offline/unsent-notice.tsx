"use client";

import Link from "next/link";
import { offlineText } from "@/i18n/offline";

const t = offlineText.unsent;

/**
 * Lo hecho sin conexión que espera a la persona: un texto que no se pudo guardar (T6b), para copiarlo, y los cambios de la
 * ficha (T6c), para confirmarlos.
 */
export default function UnsentNotice({
  refused,
  changes,
  onClose,
}: {
  refused: number;
  changes: number;
  onClose: () => void;
}) {
  return (
    <div
      role="status"
      className="wiki-float bg-wiki-canvas text-wiki-text fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 p-3 text-sm"
    >
      <div className="min-w-0 flex-1 basis-48">
        {changes > 0 && <p>{offlineText.changes.notice(changes)}</p>}
        {refused > 0 && <p>{t.notice(refused)}</p>}
      </div>
      <Link href="/sin-internet" className="btn btn-sm btn-primary" onClick={onClose}>
        {changes > 0 ? offlineText.changes.see : t.see}
      </Link>
      <button type="button" className="btn btn-sm" onClick={onClose}>
        {t.dismiss}
      </button>
    </div>
  );
}
