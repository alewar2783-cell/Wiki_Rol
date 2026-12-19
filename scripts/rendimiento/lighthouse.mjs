// Lógica pura del medidor del navegador (F12e): mediana y parseo de informes de Lighthouse.
export function mediana(valores) {
  if (!Array.isArray(valores) || valores.length === 0) {
    throw new Error("mediana: no hay valores (arreglo vacío).");
  }
  const o = [...valores].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

// Métricas de UNA corrida (JSON de Lighthouse). Si no hay `interactive`, la corrida no sirve.
export function extraerMetricas(informe) {
  const a = informe?.audits ?? {};
  const interactive = a.interactive?.numericValue;
  if (interactive == null) throw new Error("La corrida no devolvió interactive (null).");
  const items = a["network-requests"]?.details?.items ?? [];
  const bytesJs = items
    .filter((i) => i.resourceType === "Script")
    .reduce((s, i) => s + (i.transferSize ?? 0), 0);
  const score = informe?.categories?.performance?.score;
  return {
    interactive,
    lcp: a["largest-contentful-paint"]?.numericValue ?? null,
    tbt: a["total-blocking-time"]?.numericValue ?? null,
    puntaje: score == null ? null : Math.round(score * 100),
    bytesJs,
  };
}

export function medianaMetricas(corridas) {
  const campos = ["interactive", "lcp", "tbt", "puntaje", "bytesJs"];
  const r = {};
  for (const c of campos) {
    const v = corridas.map((x) => x[c]).filter((x) => x != null);
    r[c] = v.length ? mediana(v) : null;
  }
  return r;
}

export function cabecerasCookies(cookies) {
  return { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") };
}
