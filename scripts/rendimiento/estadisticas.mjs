// Estadísticas del medidor: percentil por rango más cercano (sin interpolar).
export function resumir(ms) {
  if (!Array.isArray(ms) || ms.length === 0) {
    throw new Error("resumir: no hay mediciones (arreglo vacío).");
  }
  const orden = [...ms].sort((a, b) => a - b);
  const n = orden.length;
  const pct = (p) => orden[Math.max(1, Math.ceil((p / 100) * n)) - 1];
  return { n, p50: pct(50), p95: pct(95), max: orden[n - 1] };
}
