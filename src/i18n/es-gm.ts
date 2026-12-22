import "server-only";
import { es } from "./es";

// Textos que nombran cosas que un jugador no debe saber que existen. `es.ts` viaja entero al navegador de todos (los
// componentes de cliente lo importan); esto se queda en el servidor y solo lo usan pantallas del GM.

/** Cómo se llama en la auditoría cada tabla, también las que son solo del GM. */
export const auditTables: Record<string, string> = {
  ...es.audit.tables,
  bestiary_pieces: "pieza del bestiario",
  bestiary_recipes: "receta del bestiario",
};
