// F9a: a qué se aplica la imagen editada (bloque, imagen base de un mapa o capa de un mapa) y cómo viaja
// ese destino por la URL del editor. Todo lo que llega por la URL se valida: nunca se confía en él.

export type EditTarget =
  | { kind: "bloque"; id: string; pageId: string }
  | { kind: "mapa"; id: string }
  | { kind: "capa"; id: string };

/** Un UUID en texto (el mismo que se exige en la URL del editor y en la ruta). */
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lee `?para=<tipo>:<id>&pagina=<id>`. `null` si falta algo o no es un UUID. */
export function parseTarget(
  para: string | undefined,
  pagina: string | undefined,
): EditTarget | null {
  if (!para) return null;
  const sep = para.indexOf(":");
  if (sep === -1) return null;
  const kind = para.slice(0, sep);
  const id = para.slice(sep + 1);
  if (!UUID.test(id)) return null;
  if (kind === "bloque") {
    return pagina && UUID.test(pagina) ? { kind, id, pageId: pagina } : null;
  }
  if (kind === "mapa" || kind === "capa") return { kind, id };
  return null;
}

/** Parte de la URL del editor que identifica el destino (los ids son UUID: no hace falta codificarlos). */
export function targetQuery(target: EditTarget): string {
  return target.kind === "bloque"
    ? `para=bloque:${target.id}&pagina=${target.pageId}`
    : `para=${target.kind}:${target.id}`;
}

/**
 * Ruta a la que vuelve el editor: solo rutas relativas del mismo mundo (`/w/<slug>` y lo que cuelga).
 * Cualquier otra cosa (otro origen, `//`, `\`, `..`, otro mundo) cae en la portada del mundo.
 */
export function safeReturnPath(raw: string | undefined, worldSlug: string): string {
  const fallback = `/w/${worldSlug}`;
  if (!raw) return fallback;
  const base = `/w/${worldSlug}`;
  if (!raw.startsWith(base)) return fallback;
  // Tras el slug debe terminar la ruta o seguir un separador (así «/w/eldorian» no cuela por «/w/eldoria»).
  const rest = raw.slice(base.length);
  if (rest !== "" && !/^[/?#]/.test(rest)) return fallback;
  if (raw.includes("//") || raw.includes("\\") || raw.includes("..")) return fallback;
  // Puntos o barras codificados, y caracteres de control o espacios.
  if (/%2e|%5c|%2f/i.test(raw) || /[\u0000- \u007f]/.test(raw)) return fallback;
  return raw;
}

/** Enlace a la pantalla del editor para una imagen y un destino, con la ruta de vuelta codificada. */
export function editorHref(
  worldSlug: string,
  assetId: string,
  target: EditTarget,
  returnTo: string,
): string {
  return `/w/${worldSlug}/imagen/${assetId}/editar?${targetQuery(target)}&volver=${encodeURIComponent(returnTo)}`;
}

/** Un parámetro de la URL de Next (`string | string[] | undefined`) como valor único: una lista (repetido) no vale. */
export function singleParam(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}
