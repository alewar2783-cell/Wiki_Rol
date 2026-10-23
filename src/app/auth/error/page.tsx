import Link from "next/link";
import { es } from "@/i18n/es";

export default function AuthErrorPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="font-display text-wiki-danger text-3xl font-bold">{es.auth.errorTitle}</h1>
      <p className="text-wiki-muted">{es.auth.errorBody}</p>
      <Link href="/" className="text-wiki-link underline-offset-4 hover:underline">
        {es.auth.backHome}
      </Link>
    </main>
  );
}
