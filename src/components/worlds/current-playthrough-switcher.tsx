"use client";

import { useRef } from "react";
import { es } from "@/i18n/es";
import { setCurrentPlaythrough } from "@/server/actions/settings";

type Props = {
  worldId: string;
  options: { id: string; label: string }[];
  currentId: string | null;
};

// Selector del GM en la barra superior: la partida que se está jugando ahora (HIER-09).
// Al elegir otra opción, el formulario se envía solo.
export function CurrentPlaythroughSwitcher({ worldId, options, currentId }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  if (options.length === 0) return null;

  return (
    <form ref={formRef} action={setCurrentPlaythrough} className="hidden sm:block">
      <input type="hidden" name="worldId" value={worldId} />
      <label className="sr-only" htmlFor="current-playthrough">
        {es.settings.currentPlaythrough}
      </label>
      {/* key: React reinicia el formulario tras la acción; así el select toma el valor nuevo */}
      <select
        key={currentId ?? "none"}
        id="current-playthrough"
        name="playthroughId"
        defaultValue={currentId ?? ""}
        onChange={() => formRef.current?.requestSubmit()}
        className="border-wiki-accent bg-wiki-canvas text-wiki-accent max-w-56 truncate rounded-full border px-3 py-1 text-sm"
      >
        <option value="">⚔ {es.settings.noPlaythrough}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            ⚔ {option.label}
          </option>
        ))}
      </select>
    </form>
  );
}
