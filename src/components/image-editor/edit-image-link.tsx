"use client";

import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import { useEffect, useState } from "react";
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
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  // Activity oculta la página sin desmontarla: al ocultarse se suelta el «ocupado» (si no, al volver el botón
  // seguiría deshabilitado tras una navegación que sí ocurrió)
  useEffect(() => () => setPending(false), []);

  if (!canEdit(width, height)) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" disabled aria-disabled className={`${CLASS} opacity-60`}>
          <PencilSimpleIcon size={12} aria-hidden /> {label}
        </button>
        <span role="note" className="text-wiki-muted text-xs">
          {es.imageEditor.errors.tooBig}
        </span>
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-2">
      <Link
        href={href}
        className={`${CLASS} ${pending ? "pointer-events-none opacity-60" : ""}`}
        aria-disabled={pending || undefined}
        onNavigate={
          beforeNavigate
            ? (event) => {
                // Primero se termina de guardar; después se navega (igual que el enlace)
                event.preventDefault();
                if (pending) return;
                setPending(true);
                setFailed(false);
                // Si guardar falla (devuelve false o lanza) no se navega y se avisa; sin avisar, el clic
                // parecería no hacer nada
                let ok = false;
                void beforeNavigate()
                  .then((saved) => {
                    ok = saved;
                    if (saved) router.push(href);
                    else setFailed(true);
                  })
                  .catch(() => {
                    setFailed(true);
                    ok = false;
                  })
                  .finally(() => {
                    // Tras navegar bien se queda ocupado (evita un segundo empujón mientras carga la ruta)
                    if (!ok) setPending(false);
                  });
              }
            : undefined
        }
      >
        <PencilSimpleIcon size={12} aria-hidden /> {label}
      </Link>
      {failed && (
        <span role="alert" className="text-wiki-danger text-xs">
          {es.imageEditor.saveBeforeEdit}
        </span>
      )}
    </span>
  );
}
