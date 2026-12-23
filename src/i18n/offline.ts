// Textos de «Usar sin internet» (T4 y T6a), aparte de es.ts para que no viajen en todas las pantallas. Los de la app que se
// abre sin red están en sin-conexion.ts.

export const offlineText = {
  title: "Usar sin internet",
  back: "Tus mundos",
  intro:
    "Elige qué guardar en este dispositivo para leerlo sin conexión. Solo se guarda lo que tú ves. Actívalo si no lo compartes.",
  sheet: "Mi ficha",
  sheetHint: "Tus personajes, con su inventario, sus habilidades y sus notas.",
  journal: "Mi diario",
  journalHint: "Todos los capítulos de tus diarios.",
  wiki: "Wiki",
  wikiHint: "Elige qué secciones guardar. Van sin imágenes.",
  noSections: "Todavía no hay secciones para guardar.",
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
    "Las copias se actualizan solas cuando usas la app con internet. Después de 7 días sin conexión dejan de mostrarse. Se borran al cerrar sesión.",
  copy: {
    onlyOnline: "solo con internet",
    image: "Imagen",
    audio: "Audio",
    embed: "Esta parte solo se ve con internet.",
    noResult: "sin resultado",
  },
};
