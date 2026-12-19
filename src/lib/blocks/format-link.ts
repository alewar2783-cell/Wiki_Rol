/**
 * La dirección de un enlace escrita por una persona → la que se guarda, o null si no sirve.
 * Solo http y https (como el editor: `protocols` en rich-text.ts); sin protocolo se asume https.
 */
export function normalizeLinkHref(raw: string): string | null {
  const text = raw.trim();
  if (!text || /\s/.test(text)) return null;
  const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.toString();
  } catch {
    return null;
  }
}
