"use client";

import { useId, useRef } from "react";
import { es } from "@/i18n/es";
import { setCurrentPlaythrough } from "@/server/actions/settings";

type Props = {
  worldId: string;
  options: { id: string; label: string }[];
  currentId: string | null;
};

// Selector del GM en el menú del mundo: la partida que se está jugando ahora (HIER-09).
// Al elegir otra opción, el formulario se envía solo.
export function CurrentPlaythroughSwitcher({ worldId, options, currentId }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId(); // está en la barra y en el menú del celular
  if (options.length === 0) return null;

  return (
    <form ref={formRef} action={setCurrentPlaythrough} className="flex flex-col gap-1">
      <input type="hidden" name="worldId" value={worldId} />
      <label className="text-wiki-muted text-[12.5px] font-semibold" htmlFor={id}>
        {es.settings.currentPlaythrough}
      </label>
      {/* key: React reinicia el formulario tras la acción; así el select toma el valor nuevo */}
      <select
        key={currentId ?? "none"}
        id={id}
        name="playthroughId"
        defaultValue={currentId ?? ""}
        onChange={() => formRef.current?.requestSubmit()}
        className="border-wiki-border bg-wiki-bg text-wiki-text rounded-wiki min-h-11 w-full truncate border px-2 md:min-h-9"
      >
        <option value="">{es.settings.noPlaythrough}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </form>
  );
}
