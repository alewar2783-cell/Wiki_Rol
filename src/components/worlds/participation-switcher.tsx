"use client";

import { useId, useRef } from "react";
import { es } from "@/i18n/es";
import { setActiveParticipation } from "@/server/actions/invites";
import type { MyParticipation } from "@/server/queries/worlds";

type Props = { participations: MyParticipation[]; activeId: string | null };

// Selector del menú del mundo: con qué personaje y en qué partida estás jugando (R-02).
// Al elegir otra opción, el formulario se envía solo.
export function ParticipationSwitcher({ participations, activeId }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId(); // está en la barra y en el menú del celular
  if (participations.length === 0) return null;

  return (
    <form ref={formRef} action={setActiveParticipation} className="flex flex-col gap-1">
      <label className="text-wiki-muted text-[12.5px] font-semibold" htmlFor={id}>
        {es.invites.playingAs}
      </label>
      {/* key: React reinicia el formulario tras la acción; así el select toma el valor nuevo */}
      <select
        key={activeId}
        id={id}
        name="participationId"
        defaultValue={activeId ?? participations[0]?.id}
        onChange={() => formRef.current?.requestSubmit()}
        className="border-wiki-border bg-wiki-bg text-wiki-text rounded-wiki min-h-11 w-full truncate border px-2 md:min-h-9"
      >
        {participations.map((participation) => (
          <option key={participation.id} value={participation.id}>
            {participation.label}
          </option>
        ))}
      </select>
    </form>
  );
}
