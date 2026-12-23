// Los puntos de partida de un lienzo nuevo: notas y conexiones de ejemplo, con nombres inventados para reemplazar. Datos puros.
import { es } from "@/i18n/es";
import type { BoardKind, BoardTemplate, EdgeColor } from "@/lib/boards/types";

export const STARTERS = ["blank", "family", "factions", "party"] as const;
export type Starter = (typeof STARTERS)[number];

export type StarterDefinition = {
  kind: BoardKind;
  template: BoardTemplate;
  notes: { text: string; x: number; y: number }[];
  /** `from` y `to` son posiciones dentro de `notes`. */
  edges: {
    from: number;
    to: number;
    label?: string;
    color?: EdgeColor;
    directed?: boolean;
    /** Vínculo de la plantilla del árbol. */
    type?: string;
  }[];
};

const text = es.boards.starters;

export const STARTER_DEFINITIONS: Record<Starter, StarterDefinition> = {
  blank: { kind: "canvas", template: "blank", notes: [], edges: [] },
  family: {
    kind: "tree",
    template: "family",
    notes: [
      { text: text.family.grandmother, x: 0, y: 0 },
      { text: text.family.grandfather, x: 260, y: 0 },
      { text: text.family.daughter, x: 0, y: 180 },
      { text: text.family.son, x: 260, y: 180 },
    ],
    edges: [
      { from: 0, to: 1, type: "pareja" },
      { from: 0, to: 2, type: "hijo", directed: true },
      { from: 0, to: 3, type: "hijo", directed: true },
    ],
  },
  factions: {
    kind: "canvas",
    template: "blank",
    notes: [
      { text: text.factions.guild, x: 0, y: 0 },
      { text: text.factions.crown, x: 360, y: 0 },
      { text: text.factions.outlaws, x: 180, y: 220 },
    ],
    edges: [
      { from: 0, to: 1, label: text.factions.rivals, color: "red" },
      { from: 0, to: 2, label: text.factions.alliance, color: "green" },
      { from: 1, to: 2, label: text.factions.hunts, color: "gold", directed: true },
    ],
  },
  party: {
    kind: "canvas",
    template: "blank",
    notes: [
      { text: text.party.first, x: 0, y: 0 },
      { text: text.party.second, x: 0, y: 200 },
      { text: text.party.mentor, x: 300, y: 0 },
      { text: text.party.rival, x: 300, y: 200 },
    ],
    edges: [
      { from: 0, to: 1, label: text.party.mates, color: "green" },
      { from: 2, to: 0, label: text.party.teaches, color: "gold", directed: true },
      { from: 1, to: 3, label: text.party.rivals, color: "red" },
    ],
  },
};
