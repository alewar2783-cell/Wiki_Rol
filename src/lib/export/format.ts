// Tamaño legible en es-AR: «512 B», «1,5 KB», «23 MB», «1,2 GB».
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "0 B";
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ["KB", "MB", "GB"];
  let value = n / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  const text = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(value);
  return `${text} ${units[i]}`;
}
