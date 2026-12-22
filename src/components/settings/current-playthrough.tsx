"use client";

import { useRef } from "react";
import { es } from "@/i18n/es";
import { setCurrentPlaythrough } from "@/server/actions/settings";
import { settingsSelect } from "./parts";

/** La partida en curso del GM, la misma del selector de arriba. Se guarda al elegir. */
export function CurrentPlaythrough({
  worldId,
  value,
  options,
}: {
  worldId: string;
  value: string | null;
  options: { id: string; label: string }[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={setCurrentPlaythrough} className="max-w-full">
      <input type="hidden" name="worldId" value={worldId} />
      <select
        key={value ?? ""}
        name="playthroughId"
        defaultValue={value ?? ""}
        aria-label={es.settings.currentPlaythrough}
        onChange={() => formRef.current?.requestSubmit()}
        className={`${settingsSelect} w-[13rem]`}
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
        <option value="">{es.settings.noPlaythrough}</option>
      </select>
    </form>
  );
}
