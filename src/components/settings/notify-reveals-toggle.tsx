"use client";

import { useRef } from "react";
import { es } from "@/i18n/es";
import { setNotifyReveals } from "@/server/actions/settings";

// "Avisar a los jugadores cuando les revelas algo" (F6.6, S-04): se guarda al cambiarlo.
export function NotifyRevealsToggle({ worldId, value }: { worldId: string; value: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={setNotifyReveals} className="flex flex-col gap-1 text-sm">
      <input type="hidden" name="worldId" value={worldId} />
      <label className="flex items-center gap-2">
        <input
          key={String(value)}
          type="checkbox"
          name="notifyReveals"
          defaultChecked={value}
          onChange={() => formRef.current?.requestSubmit()}
        />
        {es.notifications.notifyReveals}
      </label>
      <p className="text-wiki-muted text-xs">{es.notifications.notifyRevealsHint}</p>
    </form>
  );
}
