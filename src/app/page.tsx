import Link from "next/link";
import { Suspense } from "react";
import { GoogleSignInForm } from "@/components/auth/google-sign-in-form";
import { PasswordAuthForm } from "@/components/auth/password-auth-form";
import { es } from "@/i18n/es";
import { getAuthMethods } from "@/lib/env";

// En tu PC: email y contraseña (y Google si lo configuraste). Publicada: solo Google (guía FP).
const authMethods = getAuthMethods();
const isLocalDev = process.env.NODE_ENV === "development";

// Portada: presentación + entrar / crear cuenta.
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-6 px-4 py-10 text-center">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-wiki-accent text-5xl font-bold">{es.app.name}</h1>
        <p className="text-wiki-muted">{es.app.tagline}</p>
      </div>

      {/* Suspense: los formularios leen ?next= de la dirección (useSearchParams) */}
      {authMethods.password && (
        <Suspense fallback={null}>
          <PasswordAuthForm />
        </Suspense>
      )}

      {authMethods.password && authMethods.google && (
        <p className="text-wiki-muted text-sm">{es.auth.or}</p>
      )}

      {authMethods.google && (
        <Suspense fallback={null}>
          <GoogleSignInForm />
        </Suspense>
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
