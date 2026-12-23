import { esRoulette } from "@/i18n/roulette";
import type { DrawKind, GachaError } from "./types";

/** Cómo se nombra una tirada: las extra llevan el nombre de su tabla. */
export function kindLabel(kind: DrawKind, tableName?: string): string {
  return kind === "extra" && tableName ? esRoulette.extraTable(tableName) : esRoulette.kind[kind];
}

export function errorText(error: GachaError): string {
  return esRoulette.errors[error.code];
}
