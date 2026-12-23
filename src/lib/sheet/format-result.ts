import type { Locked } from "@/engines/formula/evaluate";
import { LOCKED_SHORT } from "@/i18n/locked";

/** Un resultado como se escribe en la ficha: 3, -1,5 u «oculto». */
export function formatResult(value: number | Locked): string {
  return typeof value === "number"
    ? value.toLocaleString("es", { maximumFractionDigits: 2 })
    : LOCKED_SHORT;
}
