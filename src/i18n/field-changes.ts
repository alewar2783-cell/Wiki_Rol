import { es } from "./es";
import type { SheetFieldKind } from "@/lib/sheets/definition";

// Textos de reacomodar los campos de la ficha (A6): mover, cambiar el tipo, pasar a Notas y deshacer.

const kind = (one: SheetFieldKind) => es.sheets.kinds[one];

export const fieldChangesText = {
  toPublic: (label: string) => `${label} (lo ven tus compañeros)`,
  toNotes: "Pasar a Notas",
  toNotesNamed: (label: string) => `Pasar ${label} a Notas`,
  moved: (label: string, to: string) => `«${label}» pasó a ${to}.`,
  converted: (label: string, to: SheetFieldKind) => `«${label}» ahora es de tipo ${kind(to)}.`,
  noted: (label: string) => `«${label}» pasó a Notas.`,
  undo: "Deshacer",
  undoNamed: (what: string) => `Deshacer: ${what}`,
  undone: (label: string) => `«${label}» volvió a estar como antes.`,
  kept: (label: string) =>
    `«${label}» volvió a la ficha. La nota se quedó en Notas: bórrala si ya no la quieres.`,
  cancel: "Cancelar",
  closeNotice: "Cerrar el aviso",
  lossy: {
    title: (to: SheetFieldKind) => `Cambiar el tipo a ${kind(to)}`,
    text: (label: string, value: string, to: SheetFieldKind) =>
      `El valor de «${label}» (${value}) no entra completo en el tipo ${kind(to)}.`,
    kept: "Si sigues, se guarda el valor de ahora y vuelve al deshacer el cambio.",
    go: "Cambiar igual",
  },
  notes: {
    title: (label: string) => `Pasar «${label}» a Notas`,
    text: "Su nombre y su valor se escriben al final de la pestaña Notas, y el campo deja de verse en la ficha. Lo puedes deshacer.",
    hidden: "Como está oculto, la nota la ves solo tú.",
    go: "Pasar a Notas",
  },
  changed: {
    title: (label: string) => `Deshacer el cambio de «${label}»`,
    text: "El campo cambió después de eso. Si deshaces, vuelve el valor de antes y se quita el de ahora.",
    go: "Deshacer igual",
  },
  list: {
    open: "Campos cambiados",
    hint: "El último cambio de cada campo. Al deshacerlo aparece el anterior, si hubo otro.",
    loading: "Buscando los cambios…",
    empty: "No hay cambios para deshacer.",
    move: (label: string, from: string, to: string) => `«${label}» se movió de ${from} a ${to}`,
    convert: (label: string, from: SheetFieldKind, to: SheetFieldKind) =>
      `«${label}» pasó de ${kind(from)} a ${kind(to)}`,
    note: (label: string) => `«${label}» pasó a Notas`,
    was: (value: string) => `Antes: ${value}`,
    noModule: "otro módulo",
    hidden: "Oculto",
    someone: "Alguien",
  },
  errors: {
    failed: "No se pudo hacer el cambio. Vuelve a intentarlo.",
    list: "No se pudieron cargar los cambios.",
    inUse: "No se puede: hay fórmulas, habilidades, costos o efectos que dependen de este campo.",
    unsaved: "Tus notas todavía se están guardando. Vuelve a intentarlo.",
  },
};
