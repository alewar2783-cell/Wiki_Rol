import Link from "next/link";
import { es } from "@/i18n/es";
import { signInWithGoogle } from "@/server/actions/auth";

// Portada: presentación + botón de "Entrar con Google".
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="font-display text-wiki-accent text-5xl font-bold">{es.app.name}</h1>
      <p className="text-wiki-muted text-lg">{es.app.tagline}</p>

      {/* form + action: al pulsar, el servidor ejecuta signInWithGoogle (una Server Action) */}
      <form action={signInWithGoogle} className="flex w-full flex-col gap-2">
        <button
          type="submit"
          className="bg-wiki-accent text-wiki-bg rounded-wiki w-full px-4 py-3 font-bold hover:brightness-110"
        >
          {es.auth.signInWithGoogle}
        </button>
        <p className="text-wiki-muted text-sm">{es.auth.privacyNote}</p>
      </form>

      <Link href="/demo" className="text-wiki-link underline-offset-4 hover:underline">
        {es.home.previewLink} →
      </Link>
    </main>
  );
}
