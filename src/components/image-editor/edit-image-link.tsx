"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { es } from "@/i18n/es";
import { canEdit } from "@/lib/image-edit/export";

// F9a: el botón «Editar imagen» de los puntos de entrada (bloque de imagen, imagen base y capas del mapa).
// Es un enlace al editor; si la imagen no se puede abrir (más de 4096 px o sin medidas conocidas) queda
// deshabilitado y lo explica.

const CLASS =
  "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-xs";

type Props = {
  href: string;
  width: number | null;
  height: number | null;
  label: string;
  /**
   * Se espera antes de navegar (p. ej. a que termine el autoguardado de la página). Si devuelve `false` no se
   * navega. Sin esto, el enlace navega de inmediato.
   */
  beforeNavigate?: () => Promise<boolean>;
};

export function EditImageLink({ href, width, height, label, beforeNavigate }: Props) {
  const router = useRouter();

  if (!canEdit(width, height)) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" disabled aria-disabled className={`${CLASS} opacity-60`}>
          <Pencil size={12} aria-hidden /> {label}
        </button>
        <span role="note" className="text-wiki-muted text-xs">
          {es.imageEditor.errors.tooBig}
        </span>
      </span>
    );
  }

  return (
    <Link
      href={href}
      className={CLASS}
      onNavigate={
        beforeNavigate
          ? (event) => {
              // Primero se termina de guardar; después se navega (igual que el enlace)
              event.preventDefault();
              void beforeNavigate().then((ok) => {
                if (ok) router.push(href);
              });
            }
          : undefined
      }
    >
      <Pencil size={12} aria-hidden /> {label}
    </Link>
  );
}
