"use client";

import { useSyncExternalStore } from "react";
import { es } from "@/i18n/es";

// El lugar de la pantalla Dados donde la bandeja se dibuja en grande. La bandeja vive en el marco del mundo (dock.tsx) y
// escucha las tiradas del texto: tener dos tiraría dos veces.

let stage: HTMLElement | null = null;
const listeners = new Set<() => void>();

function setStage(node: HTMLElement | null) {
  stage = node;
  for (const listener of listeners) listener();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
}

/** Dónde dibujar la bandeja grande, o null si la pantalla Dados no está abierta. */
export const useDiceStage = () =>
  useSyncExternalStore(
    subscribe,
    () => stage,
    () => null,
  );

export function DiceStage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-wiki-title text-[34px] leading-[1.1] font-bold">
        {es.nav.dice}
      </h1>
      <div ref={setStage} data-dice-stage />
    </div>
  );
}
