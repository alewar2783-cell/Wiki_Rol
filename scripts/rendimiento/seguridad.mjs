// Guardas puras: el medidor y el entorno se niegan a tocar la base del usuario.
export const PROJECT_ID_PERF = "wiki-rol-perf";
const PUERTOS_PROHIBIDOS = ["54321", "54322"];

export function assertEsEntornoAparte({ apiUrl, projectId }) {
  let puerto = "";
  try {
    puerto = new URL(apiUrl).port;
  } catch {
    throw new Error(`URL de API inválida: «${apiUrl}».`);
  }
  if (PUERTOS_PROHIBIDOS.includes(puerto)) {
    throw new Error(
      `Me niego a correr: la URL usa el puerto ${puerto}, que es la base local del usuario.`,
    );
  }
  if (projectId !== PROJECT_ID_PERF) {
    throw new Error(
      `Me niego a correr: el project_id es «${projectId}» y tiene que ser «${PROJECT_ID_PERF}».`,
    );
  }
}

// project_id declarado en el contenido de un config.toml (o null)
export function leerProjectId(contenido) {
  const m = /^\s*project_id\s*=\s*"([^"]*)"/m.exec(contenido ?? "");
  return m ? m[1] : null;
}

// La carpeta temporal tiene que ser inequívocamente la del entorno aparte antes de
// pasarla al CLI (--workdir) o de borrarla. `leerArchivo(ruta)` devuelve el texto o null.
export function assertDirEsAparte(dir, leerArchivo, { exigirConfig = false } = {}) {
  const nombre =
    String(dir)
      .replace(/[\\/]+$/, "")
      .split(/[\\/]/)
      .pop() ?? "";
  if (!nombre.startsWith(PROJECT_ID_PERF)) {
    throw new Error(
      `Me niego a correr: la carpeta «${dir}» no se llama «${PROJECT_ID_PERF}…» (PERF_DIR mal puesto).`,
    );
  }
  if (!exigirConfig) return;
  const config = leerArchivo(`${String(dir).replace(/[\\/]+$/, "")}/supabase/config.toml`);
  if (config == null) {
    throw new Error(`Me niego a correr: falta ${dir}/supabase/config.toml.`);
  }
  const id = leerProjectId(config);
  if (id !== PROJECT_ID_PERF) {
    throw new Error(
      `Me niego a correr: el project_id de ${dir}/supabase/config.toml es «${id}» y tiene que ser «${PROJECT_ID_PERF}».`,
    );
  }
}
