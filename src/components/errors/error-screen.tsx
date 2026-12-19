"use client";

import Link from "next/link";
import { es } from "@/i18n/es";
import { describeError } from "@/lib/errors/user-message";

/**
 * Lo que ve el jugador cuando algo falla: texto fijo, un código para el GM, «Reintentar» y una
 * salida. Nunca el detalle técnico, que puede nombrar algo oculto (PERMISSIONS F-20).
 * `inWorld`: dentro de un mundo, para dejar a la vista el menú lateral y volver a su portada.
 */
export function ErrorScreen({
  error,
  retry,
  exitHref,
  exitLabel,
  fullScreen,
}: {
  error: unknown;
  retry: () => void;
  exitHref: string;
  exitLabel: string;
  fullScreen?: boolean;
}) {
  const { title, body, code } = describeError(error);
  return (
    <main
      role="alert"
      className={`mx-auto flex max-w-md flex-col items-center justify-center gap-4 px-4 text-center ${
        fullScreen ? "min-h-screen" : "min-h-[60vh]"
      }`}
    >
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-wiki-muted">{body}</p>
      {code && (
        <p className="text-wiki-muted text-sm">
          {es.errors.codeLabel}: <code className="font-mono">{code}</code>
        </p>
      )}
      <div className="flex gap-4">
        <button
          type="button"
          onClick={() => retry()}
          className="border-wiki-border bg-wiki-panel rounded-wiki border px-4 py-2"
        >
          {es.errors.retry}
        </button>
        <Link
          href={exitHref}
          className="text-wiki-link self-center underline-offset-4 hover:underline"
        >
          {exitLabel}
        </Link>
      </div>
    </main>
  );
}
