import { slugify } from "./slug";

// Direcciones de las páginas: /w/eldoria/p/la-cueva-de-lyra-f5270756
// El título es solo para leer (puede cambiar); lo que manda son los 8 últimos caracteres del id
// (la parte más al azar). Las direcciones viejas con el id completo siguen funcionando.

const SHORT_ID = /^[0-9a-f]{8}$/;
const FULL_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** "La cueva de Lyra" + id → "la-cueva-de-lyra-f5270756" (sin título: solo "f5270756"). */
export function pageSegment(id: string, title?: string | null): string {
  const short = id.slice(-8);
  const slug = title ? slugify(title) : "";
  return slug ? `${slug}-${short}` : short;
}

/** La dirección de una página. Sin título, al abrirla se completa sola (CanonicalPagePath). */
export function pageHref(worldSlug: string, id: string, title?: string | null): string {
  return `/w/${worldSlug}/p/${pageSegment(id, title)}`;
}

/** Qué página pide una dirección: el id completo, o sus 8 últimos caracteres. */
export function parsePageSegment(segment: string): { fullId: string } | { shortId: string } | null {
  const value = decodeURIComponent(segment).toLowerCase();
  if (FULL_ID.test(value)) return { fullId: value };
  const short = value.slice(-8);
  if (SHORT_ID.test(short) && (value.length === 8 || value.at(-9) === "-")) {
    return { shortId: short };
  }
  return null;
}

/** ¿Esta dirección es la de esa página? (para marcar "estás aquí" en el árbol y el menú) */
export function isPagePath(pathname: string, worldSlug: string, id: string): boolean {
  const prefix = `/w/${worldSlug}/p/`;
  if (!pathname.startsWith(prefix)) return false;
  const parsed = parsePageSegment(pathname.slice(prefix.length));
  if (!parsed) return false;
  return "fullId" in parsed ? parsed.fullId === id : id.endsWith(parsed.shortId);
}

/** ¿Las dos direcciones llevan a la misma página? (con o sin título, id corto o completo) */
export function samePagePath(a: string, b: string): boolean {
  const key = (path: string) => {
    const match = /^\/w\/([^/]+)\/p\/([^/?#]+)$/.exec(path);
    const parsed = match?.[2] ? parsePageSegment(match[2]) : null;
    if (!parsed) return null;
    return `${match?.[1]}:${("fullId" in parsed ? parsed.fullId : parsed.shortId).slice(-8)}`;
  };
  const left = key(a);
  return left !== null && left === key(b);
}
