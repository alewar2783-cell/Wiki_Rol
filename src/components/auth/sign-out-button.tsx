"use client";

import { useTransition } from "react";
import { es } from "@/i18n/es";
import { signOut } from "@/server/actions/auth";

// Cerrar sesión. Después se RECARGA la página entera en vez de navegar dentro de la app:
// Next guarda las pantallas anteriores escondidas en el documento (para que "Atrás" sea
// instantáneo), y en un ordenador compartido la siguiente persona podría encontrarlas.
export function SignOutButton() {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await signOut();
          window.location.replace("/");
        })
      }
      className="border-wiki-border text-wiki-muted hover:text-wiki-text rounded-wiki border px-3 py-2 text-sm disabled:opacity-50"
    >
      {es.auth.signOut}
    </button>
  );
}
