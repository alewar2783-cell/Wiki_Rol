import { es } from "@/i18n/es";
import type { Direction, SurfaceColor, SurfaceEdge } from "./types";

// Plantillas del árbol de relaciones: qué vínculos ofrece cada una y cómo se ordenan.

export type RelationId = keyof typeof es.surface.relations;
export type Relation = {
  id: RelationId;
  color: SurfaceColor;
  dashed: boolean;
  /** true: `from` va un nivel arriba de `to`. false: los dos van a la misma altura. */
  hierarchical: boolean;
};

const rel = (
  id: RelationId,
  color: SurfaceColor,
  hierarchical: boolean,
  dashed = false,
): Relation => ({ id, color, dashed, hierarchical });

export const TEMPLATES = {
  familia: [
    rel("hijo", "link", true),
    rel("pareja", "danger", false),
    rel("hermano", "success", false),
    rel("adoptado", "link", true, true),
    rel("maestra", "warning", false),
    rel("ex", "danger", false, true),
  ],
  organizacion: [
    rel("empleado", "link", true),
    rel("aprendiz", "success", true),
    rel("socio", "warning", false),
    rel("expulsado", "danger", true, true),
  ],
  militar: [
    rel("alMando", "link", true),
    rel("recluta", "success", true),
    rel("escolta", "warning", false),
    rel("desertor", "danger", true, true),
  ],
  corte: [
    rel("vasallo", "link", true),
    rel("heredero", "warning", true),
    rel("consorte", "danger", false),
    rel("rival", "danger", false, true),
  ],
  blanco: [rel("vinculo", "link", true)],
} as const satisfies Record<string, readonly Relation[]>;

export type TemplateId = keyof typeof TEMPLATES;
export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];

export const relationsOf = (template: TemplateId): readonly Relation[] => TEMPLATES[template];

/** El tipo de una conexión dentro de su plantilla; undefined en lienzos o con un tipo desconocido. */
export const relationOf = (template: TemplateId | null | undefined, type?: string | null) =>
  template ? relationsOf(template).find((r) => r.id === type) : undefined;

export const directionOf = (relation: Relation): Direction =>
  relation.hierarchical ? "forward" : "none";

/** Lo que se lee en una conexión: su texto, o el nombre del tipo. */
export const edgeText = (edge: SurfaceEdge, template?: TemplateId | null): string => {
  if (edge.label) return edge.label;
  const relation = relationOf(template, edge.type);
  return relation ? es.surface.relations[relation.id] : "";
};
