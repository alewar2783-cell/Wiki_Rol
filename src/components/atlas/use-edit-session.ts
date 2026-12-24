"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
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

  useEffect(() => {
    const leaving = (event: BeforeUnloadEvent) => {
      if (session.dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", leaving);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      void session.flush();
    };
  }, [session]);

  return { session, state };
}
