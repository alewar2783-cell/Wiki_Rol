"use client";

import { useTransition } from "react";
import { es } from "@/i18n/es";
import { clearAudioData } from "@/lib/audio/clear-audio-data";
import { clearBestiaryDrafts } from "@/lib/bestiary/draft-storage";
import { clearSavedFights } from "@/lib/combat/saved-fights";
import { signOut } from "@/server/actions/auth";

// Cerrar sesión. Después se RECARGA la página entera en vez de navegar dentro de la app:
// Next guarda las pantallas anteriores escondidas en el documento (para que "Atrás" sea
// instantáneo), y en un ordenador compartido la siguiente persona podría encontrarlas.
export function useSignOut() {
  const [pending, startTransition] = useTransition();
  const run = () =>
    startTransition(async () => {
      await clearAudioData(); // los audios guardados en este dispositivo no son de quien venga después
      clearSavedFights(); // y las peleas que guardó el GM tampoco
      clearBestiaryDrafts(); // ni lo que dejó a medio armar en el bestiario
      await signOut();
      window.location.replace("/");
    });
  return { pending, run };
}

export function SignOutButton() {
  const { pending, run } = useSignOut();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={run}
      className="border-wiki-border text-wiki-muted hover:text-wiki-text rounded-wiki border px-3 py-2 text-sm disabled:opacity-50"
    >
      {es.auth.signOut}
    </button>
  );
}
