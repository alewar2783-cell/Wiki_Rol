/** Con qué empieza todo lo que «Mi IA» guarda en el navegador. Aparte de storage.ts: el menú de la cuenta solo necesita borrar. */
export const ASSISTANT_PREFIX = "wiki:ia:";

/** Los permisos para leer la wiki que hay en este navegador, de cualquier mundo. Hay que cortarlos antes de borrar todo. */
export function savedConnections(): string[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(`${ASSISTANT_PREFIX}llave:`))
      .flatMap((key) => {
        const link: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
        const id = link && typeof link === "object" && "connectionId" in link && link.connectionId;
        return typeof id === "string" ? [id] : [];
      });
  } catch {
    return [];
  }
}

/** Borra todo lo de «Mi IA» de este navegador: la clave, las llaves y las charlas. */
export function clearAssistant() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(ASSISTANT_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Sin permiso para guardar no hay nada que borrar
  }
}
