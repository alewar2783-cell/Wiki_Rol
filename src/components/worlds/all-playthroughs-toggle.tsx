"use client";

import { useId, useRef } from "react";
import { es } from "@/i18n/es";
import { setAllPlaythroughs } from "@/server/actions/playthrough-scope";

type Props = { worldId: string; on: boolean };

// Modo «Todas las partidas» del GM: es un filtro de vista, apagado por defecto (solo lo de la partida en curso).
export function AllPlaythroughsToggle({ worldId, on }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const id = useId();
  return (
    <form ref={formRef} action={setAllPlaythroughs} className="flex flex-col gap-1">
      <input type="hidden" name="worldId" value={worldId} />
      <input type="hidden" name="all" value={on ? "0" : "1"} />
      <label
        className="flex min-h-11 items-center gap-2 text-[12.5px] font-semibold md:min-h-9"
        htmlFor={id}
      >
        <input
          key={String(on)}
          id={id}
          type="checkbox"
          defaultChecked={on}
          onChange={() => formRef.current?.requestSubmit()}
          aria-describedby={`${id}-help`}
        />
        <span className="text-wiki-muted">{es.settings.allPlaythroughs}</span>
      </label>
      <p id={`${id}-help`} className="text-wiki-muted text-[12px]">
        {es.settings.allPlaythroughsHelp}
      </p>
    </form>
  );
}
