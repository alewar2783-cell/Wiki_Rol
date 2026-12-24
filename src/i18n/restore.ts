// Textos de «Restaurar desde un respaldo» (T9). Aparte de es.ts: es una pantalla que casi nunca se abre (T8).

import { esUsage } from "@/i18n/usage";

const many = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`;

export const esRestore = {
  link: "Restaurar desde un respaldo",
  title: "Restaurar desde un respaldo",
  intro:
    "Elige el ZIP que bajaste de «Ajustes → Respaldo». Siempre se crea un mundo nuevo: el que ya tienes no se toca. Vuelve solo contigo; después invitas a tus jugadores y le das a cada uno su personaje.",
  choose: "Elegir el ZIP",
  chooseSame: "Elegir el mismo ZIP para seguir",
  reading: "Revisando el respaldo…",
  newName: (name: string) => `${name} (restaurado)`,
  summary: {
    title: (name: string) => `Respaldo de «${name}»`,
    date: "Fecha del respaldo",
    contents: "Trae",
    pages: (n: number) => many(n, "página", "páginas"),
    sheets: (n: number) => many(n, "ficha", "fichas"),
    files: (n: number, size: string) => `${many(n, "archivo", "archivos")} (${size})`,
    space: "Lugar libre para archivos",
    spaceLeft: (left: string, total: string) => `${left} de ${total}, entre todos los mundos`,
    ownSpaceLeft: (left: string, total: string) => `${left} de ${total}`,
    noOwnSpace:
      "Los archivos no entran en tu lugar, así que no se puede restaurar. Pídele más a quien administra la wiki.",
    noSpace:
      "Los archivos no entran en el lugar libre. Si sigues, puede que algunos no se suban: mejor borra antes lo que no uses.",
    missing: (n: number) =>
      n === 1
        ? "Falta 1 archivo: no estaba en el ZIP o no es de un tipo permitido."
        : `Faltan ${n} archivos: no estaban en el ZIP o no son de un tipo permitido.`,
    skipped: (names: string) => `Esta versión de la app ya no usa: ${names}. Se saltea.`,
    emptied: (n: number) =>
      n === 1
        ? "1 bloque tiene un contenido que no es válido y va a quedar vacío."
        : `${n} bloques tienen un contenido que no es válido y van a quedar vacíos.`,
    result: "Se va a crear el mundo",
  },
  start: "Restaurar",
  resume: "Seguir",
  cancel: "Cancelar",
  other: "Elegir otro",
  progressLabel: "Progreso de la restauración",
  stage: { rows: "Datos", files: "Archivos", check: "Comprobación final" },
  progress: (stage: string, done: number, total: number) => `${stage}: ${done} de ${total}`,
  keepOpen: "No cierres esta pestaña hasta que termine.",
  pending: {
    title: "Restauración sin terminar",
    line: (name: string, date: string) => `${name}, empezada el ${date}. Todavía no la ve nadie.`,
    how: "Para seguir, elige el mismo ZIP. Lo que ya se cargó no se repite.",
    goOn: "Seguir o descartar",
    discard: "Descartar",
    confirmDiscard:
      "¿Descartar la restauración sin terminar? El ZIP y tus otros mundos no cambian.",
    stopped: "Se detuvo. Puedes seguir ahora, más tarde o descartarla.",
  },
  done: {
    title: (name: string) => `«${name}» está listo`,
    open: "Abrir el mundo",
    perfect: "Volvió todo lo que traía el respaldo.",
    problems: "Lo que no se pudo traer",
    missingFiles: (n: number) => `${many(n, "archivo", "archivos")} sin subir`,
    removed: (n: number, name: string) =>
      `${n} de «${name}»: apuntaban a algo que no estaba en el ZIP`,
    emptied: (n: number) =>
      `${many(n, "dato quedó vacío", "datos quedaron vacíos")}: apuntaban a algo que no estaba en el ZIP`,
    hidden: (n: number) =>
      `${many(n, "cosa quedó", "cosas quedaron")} solo para ti: no se pudo saber qué personaje la veía`,
    waiting: "Personajes que esperan jugador",
    waitingHint: "Invita a cada jugador y asígnale su personaje.",
  },
  problems: {
    tooBig: "El ZIP es demasiado grande: el máximo es 200 MB.",
    notOurs: "Ese archivo no es un respaldo de un mundo.",
    newer:
      "Ese respaldo es de una versión más nueva de la app. Actualiza la app y prueba otra vez.",
    damaged: "El respaldo está dañado o alguien lo cambió. No se creó nada.",
    tooManyRows: "El respaldo tiene demasiados datos: el máximo es 500 000 filas.",
    unreadable: "No se pudo leer el archivo. Prueba otra vez.",
    otherZip: "Ese no es el ZIP con el que empezaste. Elige el mismo, o descarta la restauración.",
  },
  errors: {
    notAllowed: "No puedes crear mundos con esta cuenta.",
    pending:
      "Ya hay una restauración sin terminar, o todavía se está comprobando. Recarga la página.",
    tooBig: "El respaldo es demasiado grande.",
    worldCap: esUsage.worldCapShort,
    noRoom:
      "Los archivos no entran en tu lugar, así que el mundo no aparece. Pídele más a quien administra la wiki para seguir, o descarta la restauración.",
    invalid:
      "El respaldo tiene datos que no son válidos y no se puede restaurar. Nadie vio nada: descártala.",
    lost: "Se perdió la última respuesta. Mira tu panel: es posible que el mundo ya esté listo.",
    generic: "Se cortó la restauración. Prueba seguir en unos segundos.",
  },
};
