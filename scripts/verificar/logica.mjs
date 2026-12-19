// Lógica pura de `pnpm verificar` (sin tocar Docker ni el disco): guardas, elección de e2e, resumen.
export const PROJECT_ID_PRUEBAS = "wiki-rol-test";
// Base del usuario (54321/54322) y entorno de medición (55321/55322): nunca se usan para verificar.
const PUERTOS_PROHIBIDOS = ["54321", "54322", "55321", "55322"];

export function assertEsStackPrueba({ apiUrl, projectId }) {
  let puerto = "";
  try {
    puerto = new URL(apiUrl).port;
  } catch {
    throw new Error(`Me niego a correr: URL de API inválida («${apiUrl}»).`);
  }
  if (PUERTOS_PROHIBIDOS.includes(puerto)) {
    throw new Error(`Me niego a correr: el puerto ${puerto} no es del stack de pruebas.`);
  }
  if (projectId !== PROJECT_ID_PRUEBAS) {
    throw new Error(
      `Me niego a correr: el project_id es «${projectId}» y tiene que ser «${PROJECT_ID_PRUEBAS}».`,
    );
  }
}

// Si el diff toca alguno de estos, un solo spec no alcanza: se corren todos.
const TRANSVERSALES = [
  /^supabase\/migrations\//,
  /^src\/proxy\.ts$/,
  /^src\/app\/layout\.tsx$/,
  /^src\/lib\/auth\//,
  /^src\/lib\/permissions\//,
  /^playwright\.config\.ts$/,
  /^e2e\/helpers\.ts$/,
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
  const transversal = cambiados.find((f) => TRANSVERSALES.some((re) => re.test(f)));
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
