import { es } from "@/i18n/es";
import type { DrawKind, GachaError } from "./types";

/** Cómo se nombra una tirada: las extra llevan el nombre de su tabla. */
export function kindLabel(kind: DrawKind, tableName?: string): string {
  return kind === "extra" && tableName ? es.roulette.extraTable(tableName) : es.roulette.kind[kind];
}

export function errorText(error: GachaError): string {
  return es.roulette.errors[error.code];
}
