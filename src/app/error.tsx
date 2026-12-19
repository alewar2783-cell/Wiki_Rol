"use client";

import { ErrorScreen } from "@/components/errors/error-screen";
import { es } from "@/i18n/es";

// Falla inesperada en cualquier pantalla (Next 16: el botón es `retry`, no `reset`).
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorScreen
      error={error}
      retry={retry}
      exitHref="/panel"
      exitLabel={es.errors.exit}
      fullScreen
    />
  );
}
