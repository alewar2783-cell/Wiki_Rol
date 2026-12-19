import type { es } from "@/i18n/es";
import type { ImportResult } from "./validate";

/** El mensaje para el jugador cuando la respuesta de la IA no sirve (dice qué parte falló). */
export function importErrorMessage(
  result: Extract<ImportResult, { ok: false }>,
  texts: (typeof es)["sheetAi"]["errors"],
): string {
  if (result.error !== "bad_shape") return texts[result.error];
  if (result.part === "clave_extra") return texts.shape.extra(result.detail ?? "");
  return texts.shape[result.part && result.part !== "clave_extra" ? result.part : "otra"];
}
