import type { KeyboardEvent } from "react";

/**
 * Las flechas en una fila de pestañas (`role="tablist"`), como las espera quien usa un lector de pantalla: izquierda y derecha
 * pasan de una a otra, Inicio y Fin van a las puntas. Solo mueven el foco; Enter o la barra espaciadora la abren.
 */
export function onTabKeys(event: KeyboardEvent<HTMLElement>) {
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const at = tabs.indexOf(event.target as HTMLElement);
  if (at < 0 || event.altKey || event.ctrlKey || event.metaKey) return;
  const next = {
    ArrowRight: (at + 1) % tabs.length,
    ArrowLeft: (at + tabs.length - 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  tabs[next]?.focus();
}
