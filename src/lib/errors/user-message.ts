import { es } from "@/i18n/es";

/** Lo mínimo que una pantalla de error necesita saber del error que le llega. */
export type ErrorLike = { digest?: unknown; message?: unknown };

/**
 * Lo que ve el jugador cuando algo falla: un texto fijo y un código para avisarle al GM.
 * NUNCA copia `error.message`: un mensaje de la base puede nombrar algo oculto (PERMISSIONS F-20).
 * El código es el `digest` del error (el mismo que se escribió en el registro del servidor).
 */
export function describeError(error: unknown): {
  title: string;
  body: string;
  code: string | null;
} {
  const digest = error && typeof error === "object" ? (error as ErrorLike).digest : undefined;
  const code = typeof digest === "string" && digest.length > 0 ? digest.slice(0, 24) : null;
  return { title: es.errors.title, body: es.errors.body, code };
}
