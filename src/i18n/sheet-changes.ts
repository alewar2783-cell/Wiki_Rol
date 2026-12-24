// Cómo se cuenta un cambio de la ficha hecho sin internet (T6c): «Vida: −5», «Agregaste Cuerda». Lo usan la app sin conexión y
// la lista que se confirma al volver, por eso va aparte de es.ts.

export const sheetChangeText = {
  line: (what: string, value: string) => `${what}: ${value}`,
  added: (name: string) => `Agregaste ${name}`,
  deleted: (name: string) => `Borraste ${name}`,
  used: (name: string) => `Usaste ${name}`,
  on: "sí",
  off: "no",
  none: "nada",
  /** La parte que cambió; si no está acá, alcanza con el nombre. */
  parts: {
    max: "máximo",
    target: "meta",
    name: "nombre",
    quantity: "cantidad",
    uses: "usos",
    types: "tipos",
    rarity: "rareza",
    grade: "categoría",
    slot_key: "espacio",
    slot_cost: "ocupa",
    description: "descripción",
    equipped: "equipado",
    category: "categoría",
    level: "nivel",
    rangeText: "alcance",
    costs: "costo",
    usesMax: "usos máximos",
    usesCurrent: "usos",
    recovery: "se recuperan",
    isActive: "activa",
  } as Record<string, string>,
  recovery: { rest: "Al descansar", round: "Cada ronda", manual: "A mano" } as Record<
    string,
    string
  >,
  use: {
    short: (much: string, name: string) => `Falta ${much} de ${name}.`,
    noUses: "No quedan usos.",
    gone: "El costo apunta a algo que ya no existe.",
    online: "Esta habilidad se usa con internet.",
    below: (name: string, value: string) => `${name} quedaría en ${value}.`,
    unknown: "?",
  },
};
