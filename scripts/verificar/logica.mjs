// Lógica pura de `pnpm verificar` (sin tocar Docker ni el disco): guardas, elección de e2e, resumen.
export const PROJECT_ID_PRUEBAS = "wiki-rol-test";
// Lista permitida: solo el stack de pruebas, en esta misma PC. Todo lo demás (la base del usuario
// en 54321/54322, la de medición, cualquier URL de la nube) se rechaza.
export const API_URL_PRUEBAS = "http://127.0.0.1:56321";
const HOSTS_PERMITIDOS = ["127.0.0.1", "localhost"];
const PUERTO_PRUEBAS = "56321";

export function assertEsStackPrueba({ apiUrl, projectId }) {
  let url;
  try {
    url = new URL(apiUrl);
  } catch {
    throw new Error(`Me niego a correr: URL de API inválida («${apiUrl}»).`);
  }
  if (
    url.protocol !== "http:" ||
    !HOSTS_PERMITIDOS.includes(url.hostname) ||
    url.port !== PUERTO_PRUEBAS
  ) {
    throw new Error(
      `Me niego a correr: «${apiUrl}» no es el stack de pruebas (solo http://127.0.0.1:${PUERTO_PRUEBAS} o localhost).`,
    );
  }
  if (projectId !== PROJECT_ID_PRUEBAS) {
    throw new Error(
      `Me niego a correr: el project_id es «${projectId}» y tiene que ser «${PROJECT_ID_PRUEBAS}».`,
    );
  }
}

// Si el diff toca alguno de estos (archivo exacto o carpeta con «/» al final), un solo spec no alcanza:
// se corren todos. Un test comprueba que cada ruta siga existiendo.
export const TRANSVERSALES = [
  "supabase/migrations/",
  "src/proxy.ts",
  "src/app/layout.tsx",
  "src/app/w/[worldSlug]/layout.tsx",
  "src/app/auth/",
  "src/components/auth/",
  "src/components/visibility/",
  "src/lib/auth/",
  "src/lib/visibility.ts",
  "src/server/actions/auth.ts",
  "playwright.config.ts",
  "e2e/helpers.ts",
];

/**
 * `specs` son nombres sin «.spec.ts». Devuelve {specs: string[] | "todos", motivo}.
 * @param {{cambiados: string[], specs: string[], forzados?: string[]}} p
 * @returns {{specs: string[] | "todos", motivo: string}}
 */
export function elegirE2e({ cambiados, specs, forzados }) {
  if (forzados?.includes("todos")) return { specs: "todos", motivo: "todos, elegido con --e2e" };
  if (forzados && forzados.length) {
    const falta = forzados.filter((f) => !specs.includes(f));
    if (falta.length) {
      throw new Error(`No existe e2e/${falta[0]}.spec.ts (hay: ${specs.join(", ")}).`);
    }
    return { specs: forzados, motivo: "elegidos con --e2e" };
  }
  const transversal = cambiados.find((f) =>
    TRANSVERSALES.some((t) => (t.endsWith("/") ? f.startsWith(t) : f === t)),
  );
  if (transversal) return { specs: "todos", motivo: `cambio transversal: ${transversal}` };
  const tocados = cambiados
    .map((f) => /^e2e\/(.+)\.spec\.ts$/.exec(f)?.[1])
    .filter((n) => n && n !== "canary" && specs.includes(n));
  return { specs: ["canary", ...tocados], motivo: "canario + specs modificados" };
}

const seg = (ms) => `${(ms / 1000).toFixed(1)} s`;

/** @param {{nombre: string, ok: boolean, ms: number, omitido?: boolean}[]} pasos */
export function resumen(pasos) {
  const ancho = Math.max(...pasos.map((p) => p.nombre.length));
  const lineas = pasos.map((p) => {
    const marca = p.omitido ? "–" : p.ok ? "✓" : "✗";
    const estado = p.omitido ? "omitido" : p.ok ? "ok" : "FALLÓ";
    return `  ${marca} ${p.nombre.padEnd(ancho)}  ${estado.padEnd(8)} ${p.omitido ? "" : seg(p.ms)}`;
  });
  const ok = pasos.every((p) => p.ok || p.omitido);
  const fallos = pasos.filter((p) => !p.ok && !p.omitido).map((p) => p.nombre);
  lineas.push(ok ? "\nTODO EN VERDE" : `\nFALLÓ: ${fallos.join(", ")}`);
  return { texto: lineas.join("\n"), ok };
}
