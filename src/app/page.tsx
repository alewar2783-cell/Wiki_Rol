import Link from "next/link";
import { Suspense } from "react";
import { PasswordAuthForm } from "@/components/auth/password-auth-form";
import { es } from "@/i18n/es";
import { signInWithGoogle } from "@/server/actions/auth";

// Google se activa cuando esté configurado para producción (ver docs/guias/F0-fundaciones.md).
const googleEnabled = process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true";
const isLocalDev = process.env.NODE_ENV === "development";

// Portada: presentación + entrar / crear cuenta.
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-wiki-accent text-5xl font-bold">{es.app.name}</h1>
        <p className="text-wiki-muted">{es.app.tagline}</p>
      </div>

      {/* Suspense: el formulario lee ?next= de la dirección (useSearchParams) */}
      <Suspense fallback={null}>
        <PasswordAuthForm />
      </Suspense>

      {googleEnabled && (
        <>
          <p className="text-wiki-muted text-sm">{es.auth.or}</p>
          <form action={signInWithGoogle} className="flex w-full flex-col gap-2">
            <button
              type="submit"
              className="border-wiki-border rounded-wiki w-full border px-4 py-3 font-bold hover:bg-wiki-panel"
            >
              {es.auth.signInWithGoogle}
            </button>
            <p className="text-wiki-muted text-xs">{es.auth.privacyNote}</p>
          </form>
        </>
      )}

      {isLocalDev && (
        <p className="border-wiki-warning text-wiki-warning rounded-wiki border border-dashed px-3 py-2 text-xs">
          {es.auth.localDevNote}
        </p>
      )}

      <Link href="/demo" className="text-wiki-link text-sm underline-offset-4 hover:underline">
        {es.home.previewLink} →
      </Link>
    </main>
  );
}
