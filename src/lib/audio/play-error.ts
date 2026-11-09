/**
 * ¿El rechazo de `audio.play()` es un fallo de verdad? Un `AbortError` es solo que otra orden lo interrumpió
 * (una pausa, o el cambio a otra pista antes de que arrancara): no hay nada que avisar. Lo demás sí: el navegador
 * no deja sonar sin un clic (`NotAllowedError`) o no entiende el archivo (`NotSupportedError`).
 */
export function isRealPlayFailure(error: unknown): boolean {
  return !(error instanceof Error && error.name === "AbortError");
}
