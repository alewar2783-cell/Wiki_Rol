"use client";

import { useTransition } from "react";
import { clearAssistant, savedConnections } from "@/lib/assistant/clear";
import { clearAudioData } from "@/lib/audio/clear-audio-data";
import { clearBestiaryDrafts } from "@/lib/bestiary/draft-storage";
import { clearSavedFights } from "@/lib/combat/saved-fights";
import { clearOfflineCopies } from "@/lib/offline/clear-offline-copies";
import { loadSignOut } from "@/lib/offline/load";
import { disconnectAssistant } from "@/server/actions/assistant";
import { signOut } from "@/server/actions/auth";

// Cerrar sesión. Después se RECARGA la página entera en vez de navegar dentro de la app:
// Next guarda las pantallas anteriores escondidas en el documento (para que "Atrás" sea
// instantáneo), y en un ordenador compartido la siguiente persona podría encontrarlas.
export function useSignOut(account: string) {
  const [pending, startTransition] = useTransition();
  const run = () =>
    startTransition(async () => {
      // Lo del diario que falta enviar no se borra solo: se avisa, y se puede no cerrar la sesión (T6b)
      const unsent = await loadSignOut().catch(() => null);
      if (unsent && !(await unsent.confirmSignOut(account).catch(() => true))) return;
      await clearAudioData(); // los audios guardados en este dispositivo no son de quien venga después
      await clearOfflineCopies(); // ni las copias para leer sin internet
      clearSavedFights(); // y las peleas que guardó el GM tampoco
      clearBestiaryDrafts(); // ni lo que dejó a medio armar en el bestiario
      // Su IA tampoco sigue pudiendo leer: se corta el permiso, y después se borra
      await disconnectAssistant(savedConnections()).catch(() => {});
      clearAssistant(); // ni la clave de su IA ni lo que charló con ella
      await signOut();
      clearAssistant(); // por si justo llegó una respuesta y la guardó
      window.location.replace("/");
    });
  return { pending, run };
}
