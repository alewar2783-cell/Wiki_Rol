"use client";

import { useSearchParams } from "next/navigation";
import { es } from "@/i18n/es";
import { signInWithGoogle } from "@/server/actions/auth";

// Botón "Entrar con Google". Lleva ?next= (p. ej. la invitación) para volver allí después.
export function GoogleSignInForm() {
  const next = useSearchParams().get("next") ?? "";

  return (
    <form action={signInWithGoogle} className="flex w-full flex-col gap-2">
      <input type="hidden" name="next" value={next} />
      <button
        type="submit"
        className="border-wiki-border rounded-wiki w-full border px-4 py-3 font-bold hover:bg-wiki-panel"
      >
        {es.auth.signInWithGoogle}
      </button>
      <p className="text-wiki-muted text-xs">{es.auth.privacyNote}</p>
    </form>
  );
}
