"use client";

import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { es } from "@/i18n/es";
import { signInWithPassword, signUpWithPassword, type AuthFormState } from "@/server/actions/auth";

const initialState: AuthFormState = { error: null };

const inputClass =
  "border-wiki-border bg-wiki-bg rounded-wiki w-full border px-3 py-2 text-wiki-text placeholder:text-wiki-muted";

// Formulario de "Entrar" / "Crear cuenta" con email y contraseña.
// Es un Client Component porque muestra errores y cambia de modo sin recargar.
export function PasswordAuthForm() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [signInState, signInAction, signInPending] = useActionState(
    signInWithPassword,
    initialState,
  );
  const [signUpState, signUpAction, signUpPending] = useActionState(
    signUpWithPassword,
    initialState,
  );

  // ?next=/unirse/CODIGO: a dónde volver después de entrar (p. ej. desde una invitación)
  const next = useSearchParams().get("next") ?? "";
  const isSignUp = mode === "signUp";
  const state = isSignUp ? signUpState : signInState;
  const pending = isSignUp ? signUpPending : signInPending;

  return (
    <div className="flex w-full flex-col gap-3 text-left">
      <form action={isSignUp ? signUpAction : signInAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        {isSignUp && (
          <label className="flex flex-col gap-1 text-sm">
            {es.auth.nameLabel}
            <input name="name" required autoComplete="name" className={inputClass} />
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm">
          {es.auth.emailLabel}
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            defaultValue={state.email}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {es.auth.passwordLabel}
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={isSignUp ? "new-password" : "current-password"}
            className={inputClass}
          />
          {isSignUp && <span className="text-wiki-muted text-xs">{es.auth.passwordHint}</span>}
        </label>

        {/* aria-live: los lectores de pantalla anuncian el error cuando aparece */}
        <p aria-live="polite" className="text-wiki-danger min-h-5 text-sm">
          {state.error}
        </p>

        <button
          type="submit"
          disabled={pending}
          className="bg-wiki-accent text-wiki-bg rounded-wiki w-full px-4 py-3 font-bold hover:brightness-110 disabled:opacity-60"
        >
          {isSignUp
            ? pending
              ? es.auth.signingUp
              : es.auth.signUp
            : pending
              ? es.auth.signingIn
              : es.auth.signIn}
        </button>
      </form>

      <button
        type="button"
        onClick={() => setMode(isSignUp ? "signIn" : "signUp")}
        className="text-wiki-link text-center text-sm underline-offset-4 hover:underline"
      >
        {isSignUp ? es.auth.toSignIn : es.auth.toSignUp}
      </button>
    </div>
  );
}
