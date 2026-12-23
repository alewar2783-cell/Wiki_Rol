/** El mismo corte que usa la bandeja de dados: de acá para abajo la lista, los dados y el menú son hojas. */
const PHONE = "(max-width: 767.98px)";

/**
 * Las hojas del celular, con el teclado (también en una PC con mucho zoom): el foco entra al abrirlas y no se va a lo que tapan,
 * y Escape las cierra. Devuelve cómo soltarlas: el foco vuelve a donde estaba. Se carga recién al abrir la primera.
 */
export function holdFocus(sheet: string, before: Element | null, close: () => void) {
  const box = document.querySelector<HTMLElement>(`[data-mobile-sheet="${sheet}"]`);
  const phone = () => window.matchMedia(PHONE).matches;
  if (!box || !phone()) return () => {};
  if (!box.contains(document.activeElement)) box.focus();
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented) close();
  };
  const onFocus = (event: FocusEvent) => {
    const target = event.target as Element;
    if (!box.contains(target) && !target.closest("dialog, [role=dialog]") && phone()) box.focus();
  };
  document.addEventListener("keydown", onKey);
  document.addEventListener("focusin", onFocus);
  return () => {
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("focusin", onFocus);
    if (before instanceof HTMLElement && before.isConnected) before.focus();
  };
}
