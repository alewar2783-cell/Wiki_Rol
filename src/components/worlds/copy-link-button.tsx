"use client";

import { CheckIcon } from "@/components/icons/check";
import { CopyIcon } from "@/components/icons/copy";
import { useState } from "react";
import { es } from "@/i18n/es";

// Botón que copia un texto (el enlace de invitación, el informe de una sesión) al portapapeles.
export function CopyLinkButton({
  value,
  label = es.invites.copy,
  copiedLabel = es.invites.copied,
  name,
  onBlocked,
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
  /** De qué es lo que se copia, cuando hay varios botones iguales en la pantalla. */
  name?: string;
  /** El navegador no dejó copiar: quien lo usa puede mostrar el texto para copiarlo a mano. */
  onBlocked?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Algunos navegadores bloquean el portapapeles
      onBlocked?.();
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={name ? `${copied ? copiedLabel : label}: ${name}` : undefined}
      className="btn btn-sm"
    >
      {copied ? <CheckIcon size={14} className="text-wiki-success" /> : <CopyIcon size={14} />}
      {copied ? copiedLabel : label}
    </button>
  );
}
