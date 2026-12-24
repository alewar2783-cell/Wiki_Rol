// Textos de «Usar sin internet» (T4 y T6a), aparte de es.ts para que no viajen en todas las pantallas. Los de la app que se
// abre sin red están en sin-conexion.ts.

export const offlineText = {
  title: "Usar sin internet",
  back: "Tus mundos",
  intro:
    "Elige qué guardar en este dispositivo: se abre al instante y se lee también sin conexión. Solo se guarda lo que tú ves. Actívalo si no lo compartes.",
  sheet: "Mi ficha",
  sheetHint:
    "Tus personajes, con su inventario, sus habilidades y sus notas. Sin conexión puedes cambiar los valores, los objetos y las habilidades, y tirar los dados.",
  gmSheets: "Fichas de los personajes",
  gmSheetsHint:
    "Las de todos los personajes de tu mundo, con lo oculto. Sin conexión solo se leen.",
  bothSheets: "Mis fichas y las que diriges",
  bothSheetsHint:
    "Las de tus personajes, que puedes cambiar sin conexión, y las de los mundos que diriges, solo para leer.",
  gmWarning:
    "Lo que guardas como GM incluye los secretos y queda sin cifrar. Actívalo solo en un dispositivo tuyo y con clave.",
  journal: "Mi diario",
  journalHint:
    "Todos los capítulos de tus diarios, con sus imágenes. Sin conexión puedes leerlos y escribir.",
  wiki: "Wiki",
  wikiHint: "Elige qué guardar, y si va con sus imágenes.",
  images: "Con imágenes",
  /** Para distinguir las dos llaves con un lector de pantalla. */
  imagesOf: (what: string) => `Con imágenes: ${what}`,
  noImages: "No hay imágenes para guardar.",
  /** El tamaño exacto se sabe recién al achicarlas en el dispositivo. */
  imagesCount: (count: number, size: string) =>
    count === 1 ? `1 imagen, unos ${size}` : `${count} imágenes, unos ${size}`,
  imagesAll: (what: string) => `${what} si guardas toda la wiki`,
  imagesSize: (size: string) => `unos ${size} de imágenes`,
  imagesOver: (max: string) =>
    `No entran todas: hay lugar para ${max} entre la ficha, el diario y la wiki. Las de la wiki van al final.`,
  imagesLeft: "Algunas imágenes no entraron: se llegó al tope de lo que se puede guardar.",
  downloadingImages: (done: number, total: number) => `Guardando imágenes: ${done} de ${total}…`,
  noSections: "Todavía no hay páginas para guardar.",
  whole: "Toda la wiki",
  /** Las de arriba que no tienen otras adentro. */
  loose: "Páginas sueltas",
  included: "Incluida en «Toda la wiki»",
  visits: "Páginas visitadas",
  visitsHint:
    "Lo que ya tenías activado: se guardan las páginas de la wiki que visitas. Si lo apagas, se borran.",
  pages: (count: number) => (count === 1 ? "1 página" : `${count} páginas`),
  measuring: "Calculando cuánto ocupa…",
  sizeUnknown: "No se pudo calcular cuánto ocupa",
  downloading: (done: number, total: number) => `Guardando ${done} de ${total}…`,
  saving: "Guardando…",
  noRoom: "No entra: se llegó al tope de lo que se puede guardar. Apaga otra cosa primero.",
  partial: "No entró todo: se llegó al tope de lo que se puede guardar.",
  failed: "No se pudo terminar. Revisa la conexión: lo que falte se completa solo.",
  noStorage: "Este navegador no deja guardar datos.",
  update: "Actualizar ahora",
  updating: "Actualizando…",
  updated: "Todo al día.",
  usage: "Espacio usado",
  usagePages: (used: string, max: string) => `Páginas: ${used} de ${max}`,
  usageText: (used: string, max: string) => `Texto: ${used} de ${max}`,
  usageImages: (used: string, max: string) => `Imágenes: ${used} de ${max}`,
  expires:
    "Las copias se actualizan solas cuando usas la app con internet. Después de 7 días sin conexión dejan de mostrarse. Se borran al cerrar sesión. Lo que escribas o cambies y no se haya enviado no vence ni se borra solo.",
  /** La marca de un texto que también cambió en la web. */
  writtenOffline: (stamp: string) => `Escrito sin conexión, ${stamp}`,
  unsent: {
    title: "Sin enviar",
    waiting: "Lo escribiste sin conexión. Se envía solo en cuanto se pueda.",
    refused:
      "No se pudo guardar en tu diario. Cópialo para no perderlo. Se vuelve a intentar cada tanto.",
    where: (name: string, world: string) => `${name} · ${world}`,
    copy: "Copiar",
    copied: "Copiado",
    remove: "Borrar",
    confirmRemove: "¿Borrar este texto? No se puede recuperar.",
    notice: (count: number) =>
      count === 1
        ? "Un texto que escribiste sin conexión no se pudo guardar en tu diario."
        : `${count} textos que escribiste sin conexión no se pudieron guardar en tu diario.`,
    see: "Verlos",
    dismiss: "Cerrar",
    none: "En esta cuenta no hay nada para guardar sin internet.",
  },
  changes: {
    title: "Cambios de tu ficha",
    intro:
      "Los hiciste sin conexión. Los números se suman a lo que haya ahora en la ficha. Saca lo que no quieras y confirma.",
    notice: (count: number) =>
      count === 1
        ? "Hiciste 1 cambio en tu ficha sin conexión. Falta confirmarlo."
        : `Hiciste ${count} cambios en tu ficha sin conexión. Falta confirmarlos.`,
    see: "Revisar",
    loading: "Mirando cómo está tu ficha…",
    noAnswer: "No se pudo consultar tu ficha. Revisa la conexión.",
    retry: "Reintentar",
    remove: "Sacar",
    removeThis: (text: string) => `Sacar: ${text}`,
    failed: "No se pudo aplicar",
    sending: "No hubo respuesta. Se vuelve a intentar solo.",
    clash: "También cambió en la web. ¿Con cuál te quedas?",
    mine: (value: string) => `Lo tuyo: ${value}`,
    web: (value: string) => `Lo de la web: ${value}`,
    links: "Para cambiarlo, abre tu ficha.",
    below: "Dejaría algo por debajo de 0. Usarla igual.",
    apply: (count: number) =>
      count === 0 ? "Listo" : count === 1 ? "Aplicar el cambio" : `Aplicar ${count} cambios`,
    applying: "Aplicando…",
    choose: "Elige con cuál te quedas para poder aplicar.",
    applied: "Listo, tu ficha está al día.",
    open: (name: string) => `Abrir la ficha de ${name}`,
  },
  rolls: {
    title: "Tiradas sin enviar",
    refused:
      "Estas tiradas no se pudieron pasar al registro de la partida. Se vuelve a intentar cada tanto.",
    notice: (count: number) =>
      count === 1
        ? "Una tirada que hiciste sin conexión no se pudo pasar al registro."
        : `${count} tiradas que hiciste sin conexión no se pudieron pasar al registro.`,
    remove: "Borrar",
    removeThis: (label: string) => `Borrar: ${label}`,
    confirmRemove: "¿Borrar esta tirada? No se puede recuperar.",
  },
  signOut: {
    title: "Falta enviar algo",
    left: (count: number) =>
      count === 1
        ? "Queda 1 cosa sin enviar guardada en este celular."
        : `Quedan ${count} cosas sin enviar guardadas en este celular.`,
    explain:
      "Si cierras sesión, se quedan acá hasta que vuelvas a entrar con esta cuenta. No están cifradas: si el celular no es tuyo, bórralas.",
    keep: "Cerrar sesión y dejarlas",
    remove: "Borrarlas y cerrar sesión",
    stay: "No cerrar sesión",
  },
  copy: {
    onlyOnline: "solo con internet",
    audio: "Audio",
    embed: "Esta parte solo se ve con internet.",
    noResult: "sin resultado",
    hidden: "oculto",
  },
};
