// Cómo se cuenta un cambio de la ficha hecho sin internet (T6c): «Vida: −5», «Agregaste Cuerda». Lo usan la app sin conexión y
// la lista que se confirma al volver, por eso va aparte de es.ts.

export const sheetChangeText = {
  line: (what: string, value: string) => `${what}: ${value}`,
  added: (name: string) => `Agregaste ${name}`,
  deleted: (name: string) => `Borraste ${name}`,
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
  } as Record<string, string>,
};
