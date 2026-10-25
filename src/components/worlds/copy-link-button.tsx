"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { es } from "@/i18n/es";

// Botón que copia un texto (el enlace de invitación) al portapapeles.
export function CopyLinkButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Algunos navegadores bloquean el portapapeles: el enlace sigue visible para copiarlo a mano
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="border-wiki-border text-wiki-muted hover:text-wiki-text rounded-wiki flex items-center gap-1 border px-2 py-1 text-xs"
    >
      {copied ? <Check size={14} className="text-wiki-success" /> : <Copy size={14} />}
      {copied ? es.invites.copied : es.invites.copy}
    </button>
  );
}
