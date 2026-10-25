"use client";

import { useRef } from "react";
import { es } from "@/i18n/es";
import { setActiveParticipation } from "@/server/actions/invites";
import type { MyParticipation } from "@/server/queries/worlds";

type Props = { participations: MyParticipation[]; activeId: string | null };

// Selector de la barra superior: con qué personaje y en qué partida estás jugando (R-02).
// Al elegir otra opción, el formulario se envía solo.
export function ParticipationSwitcher({ participations, activeId }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  if (participations.length === 0) return null;

  return (
    <form ref={formRef} action={setActiveParticipation} className="hidden sm:block">
      <label className="sr-only" htmlFor="active-participation">
        {es.invites.playingAs}
      </label>
      {/* key: React reinicia el formulario tras la acción; así el select toma el valor nuevo */}
      <select
        key={activeId}
        id="active-participation"
        name="participationId"
        defaultValue={activeId ?? participations[0]?.id}
        onChange={() => formRef.current?.requestSubmit()}
        className="border-wiki-accent bg-wiki-canvas text-wiki-accent max-w-56 truncate rounded-full border px-3 py-1 text-sm"
      >
        {participations.map((participation) => (
          <option key={participation.id} value={participation.id}>
            🧝 {participation.label}
          </option>
        ))}
      </select>
    </form>
  );
}
