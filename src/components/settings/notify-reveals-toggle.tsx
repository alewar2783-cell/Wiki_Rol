"use client";

import { useRef, useState } from "react";
import { BellIcon } from "@/components/icons/bell";
import { es } from "@/i18n/es";
import { settingsRow } from "./parts";
import { setNotifyReveals } from "@/server/actions/settings";

const t = es.notifications;

// "Avisar a los jugadores cuando les revelas algo" (F6.6, S-04): una fila con interruptor, como en el mockup aprobado.
// Se guarda al cambiarlo; el subtítulo dice qué pasa con el valor actual.
export function NotifyRevealsToggle({ worldId, value }: { worldId: string; value: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  // El subtítulo sigue al interruptor al instante (el servidor confirma después)
  const [on, setOn] = useState(value);
  return (
    <form ref={formRef} action={setNotifyReveals}>
      <input type="hidden" name="worldId" value={worldId} />
      <label
        title={t.notifyRevealsHint}
        className={`${settingsRow} hover:bg-wiki-hover flex min-h-[52px] cursor-pointer items-center gap-3 px-3.5 py-2`}
      >
        <BellIcon size={18} className="text-wiki-muted shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold">{t.notifyRevealsShort}</span>
          <span className="text-wiki-muted block text-[12.5px]">
            {on ? t.notifyRevealsOn : t.notifyRevealsOff}
          </span>
        </span>
        <input
          key={String(value)}
          type="checkbox"
          role="switch"
          name="notifyReveals"
          aria-label={t.notifyReveals}
          defaultChecked={value}
          onChange={(event) => {
            setOn(event.target.checked);
            formRef.current?.requestSubmit();
          }}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className="bg-wiki-control peer-checked:bg-wiki-accent peer-focus-visible:outline-wiki-accent relative h-6 w-10 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4"
        />
      </label>
    </form>
  );
}
