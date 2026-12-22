"use client";

import { useState } from "react";
import { CheckIcon } from "@/components/icons/check";
import { LinkIcon } from "@/components/icons/link";
import { es } from "@/i18n/es";
import { pageHref } from "@/lib/page-path";
import type { Visibility } from "@/server/queries/pages";

/**
 * La dirección que se comparte. Si no la ven todos, va sin el título: el enlace puede terminar en manos de alguien que no
 * ve la página, y el título ya sería una pista. Al abrirla, la dirección se completa sola (CanonicalPagePath).
 */
export function shareHref(
  worldSlug: string,
  pageId: string,
  title: string,
  visibility: Visibility,
): string {
  return pageHref(worldSlug, pageId, visibility === "all" ? title : null);
}

// Copiar el enlace de la página. Solo copia: nunca cambia quién la ve.
export function ShareLink({ href, visibility }: { href: string; visibility: Visibility }) {
  const t = es.pageHeader;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const url = `${window.location.origin}${href}`; // solo se dibuja con la ventanita abierta, ya en el navegador

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("failed"); // sin permiso del navegador: el enlace queda a la vista para copiarlo a mano
    }
  };

  return (
    <div className="border-wiki-line flex flex-col gap-2 border-t pt-3 text-sm">
      <div className="flex gap-2">
        <input
          readOnly
          aria-label={t.linkLabel}
          value={url}
          onFocus={(event) => event.target.select()}
          className="border-wiki-border bg-wiki-bg text-wiki-muted rounded-wiki min-w-0 flex-1 border px-2 py-1 text-xs"
        />
        <button type="button" onClick={copy} className="btn">
          {state === "copied" ? (
            <CheckIcon size={16} className="text-wiki-success" />
          ) : (
            <LinkIcon size={16} />
          )}
          {state === "copied" ? t.linkCopied : t.linkCopy}
        </button>
      </div>
      <p aria-live="polite" className="text-wiki-muted text-xs">
        {state === "failed" ? t.linkFailed : t.linkHint[visibility]}
      </p>
    </div>
  );
}
