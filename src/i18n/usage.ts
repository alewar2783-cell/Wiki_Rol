// Textos del uso y los topes de cada DM (A8). Aparte de es.ts: los ven solo quienes crean mundos.

const worlds = (n: number) => `${n} ${n === 1 ? "mundo" : "mundos"}`;

export const esUsage = {
  mine: {
    title: "Tu espacio",
    worlds: (used: number, max: number | null) =>
      max === null ? worlds(used) : `${used} de ${worlds(max)}`,
    files: (used: string, max: string | null) =>
      max === null ? `${used} en archivos, sin tope` : `${used} de ${max} en archivos`,
    meter: "Espacio usado",
    warn: "Te queda poco lugar para archivos. Si se llena no podrás subir más, pero todo lo demás sigue andando y no se borra nada.",
    full: "No te queda lugar para archivos. Todo lo demás sigue andando y no se borra nada. Si necesitas más, pídeselo a quien administra la wiki.",
    state: { active: "", trash: "en la papelera", restoring: "a medio restaurar" },
    leftover: "De mundos que ya borraste",
  },
  worldCap: (used: number, max: number) =>
    `Ya tienes ${used} de ${worlds(max)}. Cuentan también los que están en la papelera o a medio restaurar. Si necesitas otro, pídeselo a quien administra la wiki.`,
  worldCapShort:
    "Ya tienes todos los mundos que puedes crear. Cuentan también los que están en la papelera o a medio restaurar.",
  noRoom:
    "No entra: ya casi no te queda lugar para archivos. Lo demás sigue andando. Si necesitas más, pídeselo a quien administra la wiki.",
  admin: {
    total: (files: string, maxFiles: string, db: string, maxDb: string) =>
      `Entre todos: ${files} de ${maxFiles} en archivos y ${db} de ${maxDb} en la base.`,
    totalWarn:
      "Queda poco lugar. Si se pasa el espacio gratis, Supabase puede restringir toda la wiki.",
    download: "La descarga del mes se mira en el panel de Supabase.",
    me: "Tú",
    otherAdmin: "administra la wiki",
    removed: "ya no está en la lista",
    never: "Todavía no entró.",
    lastSeen: (date: string) => `Entró por última vez el ${date}.`,
    absent: (date: string) => `No entra desde el ${date}: más de 3 meses.`,
    change: "Cambiar el tope",
    changeOf: (email: string) => `Cambiar el tope de ${email}`,
    maxWorlds: "Mundos",
    maxMb: "MB de archivos",
    save: "Guardar",
    saved: "Guardado.",
    badLimits: "Escribe de 0 a 100 mundos y de 0 a 1024 MB.",
    hint: "Bajar un tope no borra nada: solo impide sumar más.",
  },
  absentNotice: (email: string) => `${email} no entra desde hace más de 3 meses`,
};
