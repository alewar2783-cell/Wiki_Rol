import Link from "next/link";
import { es } from "@/i18n/es";

// Portada. En el siguiente paso de la F0 tendrá el botón real de "Entrar con Google".
export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="font-display text-wiki-accent text-5xl font-bold">{es.app.name}</h1>
      <p className="text-wiki-muted text-lg">{es.app.tagline}</p>

      <div className="flex w-full flex-col gap-2">
        <button
          type="button"
          disabled
          className="bg-wiki-accent text-wiki-bg rounded-wiki w-full px-4 py-3 font-bold opacity-50"
        >
          {es.auth.signInWithGoogle}
        </button>
        <p className="text-wiki-muted text-sm">{es.auth.comingSoon}</p>
      </div>

      <Link href="/demo" className="text-wiki-link underline-offset-4 hover:underline">
        {es.home.previewLink} →
      </Link>
    </main>
  );
}
