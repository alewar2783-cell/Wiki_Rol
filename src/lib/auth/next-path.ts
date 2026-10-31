/**
 * A dónde ir después de entrar. Solo se aceptan rutas internas ("/unirse/ABC"),
 * nunca otra web ("//sitio-malo.com", "/\sitio-malo.com" o "https://…"): evita redirecciones abiertas.
 */
export function safeNextPath(next: string | null | undefined): string {
  const path = next?.trim() ?? "";
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\")
    ? path
    : "/panel";
}
