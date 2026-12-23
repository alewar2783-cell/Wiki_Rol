// Textos de una pantalla que no todos abren: aparte de es.ts para que leer una página no los baje (T8).

// Pantalla de importación (PR 3 de la ficha con tu IA): pegar o subir lo que devolvió la IA,
// ver qué cambia, importar por tandas y deshacer
export const esSheetImport = {
  link: "Importar lo que devolvió mi IA",
  title: "Importar desde mi IA",
  back: "Volver a la ficha",
  intro:
    "Pega aquí lo que te devolvió tu IA o sube el archivo. Si subes la descarga de Notion (un archivo .zip), la reconocemos sola y traemos tus páginas. Antes de guardar vas a ver qué cambia. Nada se guarda hasta que lo confirmes y puedes deshacerlo.",
  pasteLabel: "Lo que devolvió tu IA",
  pastePlaceholder: "Pega aquí lo que te devolvió tu IA",
  upload: "Subir archivo (.json, .txt, .md, .docx)",
  preview: "Ver qué va a cambiar",
  working: "Revisando…",
  clear: "Empezar de nuevo",
  batchOf: (at: number, total: number) => `Parte ${at} de ${total}`,
  batchName: (name: string) => `«${name}»`,
  batchHint:
    "Es una ficha grande: se importa en partes. Cada parte se guarda y se deshace por separado.",
  summary: (enters: number, replaces: number, notes: number) =>
    `${enters} entran, ${replaces} se pisan, ${notes} notas`,
  groups: {
    enters: "Se completa",
    entersHint: "Campos vacíos o que todavía no tocaste.",
    replaces: "Se reemplaza",
    replacesHint: "Ya tienen un valor tuyo. Marca solo los que quieres cambiar.",
    same: "Sin cambios",
    sameHint: "Ya tienen ese valor.",
    created: "Campos nuevos",
    createdHint: "Datos que no estaban en tu ficha: se agregan como campos nuevos.",
    updated: "Campos que ya habías importado",
    objects: "Objetos nuevos",
    objectsHint:
      "Van a tu inventario. Si traen texto largo, ese texto queda en la página del objeto.",
    objectsUpdated: "Objetos que ya habías importado",
    objectsUpdatedHint: "Ya están en tu inventario. Marca solo los que quieres cambiar.",
    notes: "Notas nuevas",
    notesHint: "Textos que van a la pestaña Notas, al final.",
    review: "Para revisar",
    reviewHint:
      "Esto no se puede importar tal cual. No frena el resto: pásalo a Notas o déjalo fuera.",
    unknown: "Sin lugar en tu ficha",
    unknownHint: "Datos que tu ficha no tiene. Pásalos a Notas para no perderlos, o déjalos fuera.",
  },
  yes: "sí",
  no: "no",
  empty: "vacío",
  now: "Ahora",
  willBe: "Quedaría",
  asNote: "Pasar a Notas",
  leaveOut: "Dejar fuera",
  noteTitle: (name: string) => `Para revisar: ${name}`,
  repeatedName: "Ya tienes un campo con ese nombre.",
  units: (count: number) => (count === 1 ? "1 unidad" : `${count.toLocaleString("es")} unidades`),
  equipped: "equipado",
  uses: (count: number) => (count === 1 ? "1 uso" : `${count} usos`),
  objectLabels: {
    nombre: "Nombre",
    cantidad: "Cantidad",
    tipos: "Tipos",
    rareza: "Rareza",
    equipado: "Equipado",
    usos: "Usos",
    efectos: "Efecto",
    espacio: "Espacio",
    costo_espacio: "Lo que ocupa",
  },
  objectNotices: {
    espacio_lleno: "No cabe en ese espacio de tu equipo: entra sin equipar.",
    espacio_no_existe: "Tu ficha no tiene ese espacio de equipo: entra sin equipar.",
    tipo_fuera_de_lista:
      "Un tipo no está en la lista del mundo: se guarda igual, sin color. Si lo quieres con color, pídele al GM que lo agregue.",
    rareza_fuera_de_lista:
      "La rareza no está en la lista del mundo: se guarda igual, sin color. Si la quieres con color, pídele al GM que la agregue.",
    cuerpo_no_cambia: "Este objeto ya tiene su texto escrito: no se cambia.",
  },
  notePart: (chars: number) => `${chars.toLocaleString("es")} caracteres`,
  showMore: (count: number) => `Mostrar ${count} más`,
  nothing: "No hay nada para importar en esta parte.",
  apply: (count: number) => (count === 1 ? "Importar 1 cambio" : `Importar ${count} cambios`),
  applying: "Importando…",
  applyNext: "Importar y seguir con la siguiente tanda",
  done: (fields: number, created: number, notes: number, objects = 0) =>
    `Listo: ${fields} campos actualizados, ${created} campos nuevos y ${notes} notas${
      objects > 0 ? `, y ${objects === 1 ? "1 objeto" : `${objects} objetos`}` : ""
    }.`,
  doneNothing: "Listo: no había nada que cambiar.",
  next: (at: number, total: number) => `Seguir con la parte ${at} de ${total}`,
  finished: "Terminaste con todas las partes.",
  startAnother: "Importar otro archivo",
  undo: "Deshacer",
  undoing: "Deshaciendo…",
  undone: "Deshecho: la ficha volvió a como estaba.",
  history: "Importaciones recientes",
  historyEmpty: "Todavía no importaste nada en esta ficha.",
  historyRow: (date: string, fields: number, created: number, notes: number, objects = 0) =>
    `${date}: ${fields} campos, ${created} nuevos, ${notes} notas${
      objects > 0 ? `, ${objects === 1 ? "1 objeto" : `${objects} objetos`}` : ""
    }`,
  historyUndone: "deshecha",
  historyWait: "Primero deshaz las más nuevas.",
  reasons: {
    valor_invalido: "El valor no corresponde a este campo.",
    formato: "Esto no tiene la forma esperada.",
    ref_repetido: "Este dato aparece dos veces en esta parte.",
    tipo_distinto: "El campo ya existe con otro tipo.",
    calculado: "El campo se calcula con una fórmula: no se escribe.",
    repetido: "Este campo aparece dos veces en esta parte.",
    modulo: "No hay dónde poner el campo en tu ficha.",
    tope_importacion: "Son demasiados campos nuevos de una vez: va en otra parte.",
    tope_ficha: "Tu ficha ya tiene el máximo de campos.",
    sin_permiso: "No se pueden agregar notas a esta ficha.",
    sin_tabla_objetos:
      "Tu ficha no tiene tabla de objetos. Pídele al GM que la agregue y vuelve a importar.",
    objeto_invalido:
      "No se pudo leer este objeto: le falta el nombre o aparece dos veces en el archivo.",
    invalido: "El valor no corresponde a este campo (por ejemplo, texto donde va un número).",
    desconocido: "Tu ficha no tiene este campo.",
    cortado: "Quedó incompleta.",
  },
  errors: {
    empty: "Pega lo que devolvió tu IA o sube el archivo.",
    read: "No se pudo leer el archivo.",
    generic: "No se pudo. Prueba otra vez.",
    notYours: "Solo puedes importar en tu propia ficha.",
    changed:
      "Tu ficha cambió mientras mirabas. Volví a calcular qué cambia: revísalo y confirma otra vez.",
    invalid:
      "Algo ya no se puede importar. Volví a calcular qué cambia: revísalo y confirma otra vez.",
    undoRejected:
      "No se puede deshacer: algo de lo que se importó se cambió después. Deshaz las importaciones más nuevas o corrígelo a mano.",
    viewAs: "«Ver como…» es solo para mirar: aquí no se puede importar.",
  },
} as const;
