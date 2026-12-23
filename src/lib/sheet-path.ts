// La dirección de una ficha. Los enlaces de la app llevan siempre el código (/w/eldoria/fichas/<id>), que no se rompe nunca;
// la linda (/w/eldoria/fichas/los-lobos/lyra) la calcula la base (get_sheet_address) y solo la muestra la barra.

/** `sheet`: el id de la ficha, o su dirección linda («los-lobos/lyra»). */
export function sheetPath(worldSlug: string, sheet: string): string {
  return `/w/${worldSlug}/fichas/${sheet}`;
}

/** La pantalla de importar de una ficha; con `images`, la de traer solo las imágenes. */
export function sheetImportPath(worldSlug: string, sheetId: string, images = false): string {
  return `${sheetPath(worldSlug, sheetId)}/importar${images ? "?imagenes=1" : ""}`;
}
