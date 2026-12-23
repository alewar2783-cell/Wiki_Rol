// Lo que lee la IA conectada (no la persona). Solo lo usa el servidor.
export const esAgentTools = {
  title: "Wiki Rol",
  instructions:
    "Wiki de una campaña de rol. Por ahora solo se puede comprobar la conexión: las herramientas para leer la wiki todavía no están.",
  status: {
    title: "Estado de la conexión",
    description:
      "Dice a qué mundo de Wiki Rol está conectada esta IA, qué permiso tiene y hasta cuándo.",
    answer: (world: string, canPropose: boolean, until: string) =>
      `Conectada al mundo «${world}» hasta el ${until}. Permiso: ${canPropose ? "leer y proponer cambios" : "solo leer"}. Las herramientas para leer la wiki todavía no están disponibles.`,
  },
};
