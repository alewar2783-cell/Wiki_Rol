// Identificadores nuevos para un mundo restaurado (T9). Todos empiezan con los 12 dígitos del mundo nuevo: así la base
// comprueba de un vistazo que ninguno apunta a otro mundo. El cambio sale siempre igual para el mismo ZIP y el mismo
// mundo, y por eso una restauración cortada se puede seguir. Los 8 últimos dígitos no cambian: son los de los enlaces cortos.

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PREFIX = 13;

/** 24 bits del identificador entero (FNV-1a): dos del ejemplo pueden terminar igual y tienen que seguir siendo distintos. */
function digest(id: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  }
  hash ^= hash >>> 15;
  return ((hash >>> 0) & 0xffffff).toString(16).padStart(6, "0");
}

export function newId(oldId: string, oldWorld: string, newWorld: string): string {
  const id = oldId.toLowerCase();
  if (id === oldWorld.toLowerCase()) return newWorld;
  const mix = digest(id);
  return `${newWorld.slice(0, PREFIX)}-4${mix.slice(0, 3)}-8${mix.slice(3)}-${id.slice(24)}`;
}

/** Cambia todos los identificadores de un texto, también los que van adentro de menciones, imágenes y rutas. */
export function remapText(text: string, oldWorld: string, newWorld: string): string {
  // Los que todavía no son de este mundo: la misma cuenta que hace la base
  const foreign = new RegExp(`(?!${newWorld.slice(0, PREFIX)})${UUID}`, "gi");
  let out = text;
  // Dos identificadores pueden compartir dígitos en un texto armado a propósito: se repite hasta que no quede ninguno
  for (let turn = 0; turn < 10; turn += 1) {
    const next = out.replace(foreign, (id) => newId(id, oldWorld, newWorld));
    if (next === out) return out;
    out = next;
  }
  return out;
}
