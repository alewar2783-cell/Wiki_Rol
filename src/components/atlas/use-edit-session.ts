"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EditSession, type OpenAtlas } from "@/lib/atlas/edit-session";
import { openAtlasEditor, saveAtlasEdit } from "@/server/actions/atlas";

/** Una sesión de edición por pantalla. Avisa antes de cerrar con algo sin guardar, y guarda lo que falte al salir. */
export function useEditSession(worldId: string, mapId: string, opened: OpenAtlas) {
  const [session] = useState(
    () =>
      new EditSession(opened, {
        open: () => openAtlasEditor(worldId, mapId),
        save: (edit) => saveAtlasEdit(worldId, edit),
      }),
  );
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);

  // Next deja la pantalla viva, oculta, al ir a otra: al volver, lo que hay acá puede ser viejo
  const hidden = useRef(false);
  useEffect(() => {
    if (hidden.current) void session.refresh();
    hidden.current = false;
    const leaving = (event: BeforeUnloadEvent) => {
      if (session.dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", leaving);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      hidden.current = true;
      void session.flush();
    };
  }, [session]);

  return { session, state };
}
