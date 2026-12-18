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
