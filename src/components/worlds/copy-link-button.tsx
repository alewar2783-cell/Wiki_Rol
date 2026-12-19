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
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Algunos navegadores bloquean el portapapeles: el texto sigue visible para copiarlo a mano
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="border-wiki-border text-wiki-muted hover:text-wiki-text rounded-wiki flex items-center gap-1 border px-2 py-1 text-xs"
    >
      {copied ? <CheckIcon size={14} className="text-wiki-success" /> : <CopyIcon size={14} />}
      {copied ? copiedLabel : label}
    </button>
  );
}
