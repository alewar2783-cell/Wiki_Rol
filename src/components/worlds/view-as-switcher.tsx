"use client";

import { useId, useRef } from "react";
import { es } from "@/i18n/es";
import { setViewAs } from "@/server/actions/view-as";

type Props = {
  worldId: string;
  options: { id: string; label: string }[];
  currentId: string | null;
};

// "Ver como…" (ROLE-08): el GM elige un personaje en una partida y ve la wiki como él.
export function ViewAsSwitcher({ worldId, options, currentId }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId(); // está en la barra y en el menú del celular
  if (options.length === 0) return null;

  return (
    <form ref={formRef} action={setViewAs} className="flex flex-col gap-1">
      <input type="hidden" name="worldId" value={worldId} />
      <label className="text-wiki-muted text-[12.5px] font-semibold" htmlFor={id}>
        {es.viewAs.label}
      </label>
      {/* key: React reinicia el formulario tras la acción; así el select toma el valor nuevo */}
      <select
        key={currentId ?? "gm"}
        id={id}
        name="participationId"
        defaultValue={currentId ?? ""}
        onChange={() => formRef.current?.requestSubmit()}
        className="border-wiki-border bg-wiki-bg text-wiki-text rounded-wiki min-h-11 w-full truncate border px-2 md:min-h-9"
      >
        <option value="">{es.viewAs.asGm}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </form>
  );
}
