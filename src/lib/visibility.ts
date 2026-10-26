import { z } from "zod";

// Visibilidad de bloques y filas de la Infobox (PERMISSIONS §3): lo que el GM elige.
// "all" en un bloque o una fila significa "como su contenedor" (página, panel…): nunca es más
// visible que lo que lo contiene (LAY-07).

export const visibilityValueSchema = z.object({
  visibility: z.enum(["gm", "all", "custom"]),
  visibleTo: z.array(z.uuid()).max(50),
});
export type VisibilityValue = z.infer<typeof visibilityValueSchema>;

export type AudienceOption = { id: string; label: string };
export type AudienceGroups = {
  campaigns: AudienceOption[];
  playthroughs: AudienceOption[];
  characters: AudienceOption[];
  participations: AudienceOption[];
};

export const inheritedVisibility: VisibilityValue = { visibility: "all", visibleTo: [] };

/** ¿Tiene una visibilidad propia (oculto o revelado a algunos)? Los indicadores del GM solo salen entonces. */
export function isRestricted(value: VisibilityValue | null | undefined): boolean {
  return value?.visibility === "gm" || value?.visibility === "custom";
}

/** Texto para el GM: quién puede ver esto (PERM-07). */
export function describeVisibility(
  value: VisibilityValue,
  groups: AudienceGroups,
  texts: { hidden: string; inherited: string; revealedTo: string; nobody: string },
): string {
  if (value.visibility === "gm") return texts.hidden;
  if (value.visibility === "all") return texts.inherited;
  const labels = new Map(
    [
      ...groups.campaigns,
      ...groups.playthroughs,
      ...groups.characters,
      ...groups.participations,
    ].map((option) => [option.id, option.label]),
  );
  const names = value.visibleTo
    .map((id) => labels.get(id))
    .filter((name): name is string => !!name);
  return names.length > 0 ? `${texts.revealedTo} ${names.join(", ")}` : texts.nobody;
}
