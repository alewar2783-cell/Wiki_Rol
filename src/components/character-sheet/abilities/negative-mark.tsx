import { es } from "@/i18n/es";

/** Una barra que pasó de 0 queda vacía; esto avisa, en rojo, que el número es negativo. */
export function NegativeMark({ current }: { current: number | null }) {
  if (current === null || current >= 0) return null;
  return <span className="text-wiki-danger text-xs font-semibold">{es.abilities.negative}</span>;
}
