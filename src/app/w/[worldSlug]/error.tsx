"use client";

import { useParams } from "next/navigation";
import { ErrorScreen } from "@/components/errors/error-screen";
import { es } from "@/i18n/es";

// Falla dentro de un mundo: el menú y la barra (del layout) siguen ahí; solo el contenido muestra el error.
export default function WorldErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const { worldSlug } = useParams<{ worldSlug: string }>();
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      exitHref={`/w/${worldSlug}`}
      exitLabel={es.errors.exitWorld}
    />
  );
}
