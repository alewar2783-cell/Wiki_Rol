"use client";

import { es } from "@/i18n/es";
import { describeError } from "@/lib/errors/user-message";

// Falla en el layout raíz: reemplaza todo el documento, así que lleva su propio <html>, <body> y
// estilos mínimos (no llegan los del tema). Mismo criterio: texto fijo + código, sin detalle.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const { body, code } = describeError(error);
  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 16,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#14161c",
          color: "#e8e6e1",
        }}
      >
        <title>{es.errors.globalTitle}</title>
        <h1 style={{ fontSize: 20 }}>{es.errors.globalTitle}</h1>
        <p style={{ maxWidth: 420, color: "#a8a59d" }}>{body}</p>
        {code && (
          <p style={{ fontSize: 14, color: "#a8a59d" }}>
            {es.errors.codeLabel}: <code>{code}</code>
          </p>
        )}
        <div style={{ display: "flex", gap: 16 }}>
          <button type="button" onClick={() => retry()} style={{ padding: "8px 16px" }}>
            {es.errors.retry}
          </button>
          {/* Un <a> común: el router de Next puede ser lo que falló */}
          <a href="/panel" style={{ alignSelf: "center", color: "#8ab4f8" }}>
            {es.errors.exit}
          </a>
        </div>
      </body>
    </html>
  );
}
