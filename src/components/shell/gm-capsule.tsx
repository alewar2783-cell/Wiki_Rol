import type { ReactNode } from "react";
import { CrownSimpleIcon } from "@/components/icons/crown-simple";

/**
 * Los botones de la cápsula: callados hasta que están prendidos (`aria-pressed`). En pantallas táctiles y angostas miden
 * 44 px.
 */
export const capsuleButton =
  "btn btn-sm btn-quiet text-wiki-text px-2.5 pointer-coarse:min-w-11 max-md:h-11 max-md:min-w-11 aria-pressed:bg-wiki-accent! aria-pressed:text-wiki-bg!";

const PLACEMENT = {
  /** Al final de algo que se desplaza (una página, una ficha): queda pegada abajo. */
  sticky: "sticky bottom-2 z-20 mt-auto self-center max-md:-ml-2 max-md:self-start",
  /** Encima de un plano o un mapa: el que la usa tiene que ser `relative`. */
  overlay:
    "absolute bottom-2 left-1/2 z-20 w-max -translate-x-1/2 max-md:left-2 max-md:translate-x-0",
  /** Igual que `overlay`, pero en una pantalla baja ocupa su propia franja debajo del plano, para no taparle el final. */
  strip:
    "absolute bottom-2 left-1/2 z-20 w-max -translate-x-1/2 max-md:left-2 max-md:translate-x-0 short:static short:my-1 short:translate-x-0 short:self-center max-md:short:ml-2 max-md:short:self-start",
} as const;

/**
 * La cápsula del GM, flotando abajo de lo que se mira: queda fuera del contenido para que se vea igual que lo ve un jugador.
 * En el celular va a la izquierda: a la derecha está el dado. Quien la usa solo la dibuja para el GM.
 */
export function GmCapsule({
  label,
  placement = "sticky",
  className = "",
  children,
}: {
  /** Nombre accesible del grupo. */
  label: string;
  placement?: keyof typeof PLACEMENT;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`wiki-float bg-wiki-bg! border-wiki-gm-line flex items-center rounded-[14px] p-1.5 max-md:p-1 md:gap-0.5 ${PLACEMENT[placement]} ${className}`}
    >
      <CrownSimpleIcon size={18} aria-hidden className="text-wiki-gm mx-1.5 hidden pane-sm:block" />
      {children}
    </div>
  );
}
