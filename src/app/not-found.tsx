import Link from "next/link";
import { es } from "@/i18n/es";

// Página "no encontrada". También se muestra cuando algo existe pero no tienes acceso:
// así no se revela que existe (PERMISSIONS F-20).
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="font-display text-wiki-accent text-6xl font-bold">404</p>
      <h1 className="text-xl font-bold">{es.notFound.title}</h1>
      <p className="text-wiki-muted">{es.notFound.body}</p>
      <Link href="/panel" className="text-wiki-link underline-offset-4 hover:underline">
        {es.worlds.backToPanel}
      </Link>
    </main>
  );
}
