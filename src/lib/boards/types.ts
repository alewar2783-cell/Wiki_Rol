// Anclas, tableros y «Vínculos»: la forma de lo que devuelve la base y de lo que aceptan las
// acciones. La base ya filtró por visibilidad; acá solo se valida la forma.
import { z } from "zod";

export const CARD_TYPES = ["page", "map", "dungeon", "board"] as const;
export const BOARD_KINDS = ["canvas", "tree"] as const;
export const BOARD_TEMPLATES = ["blank", "family", "organization", "military", "court"] as const;
export const EDGE_COLORS = [
  "gold",
  "red",
  "green",
  "blue",
  "purple",
  "white",
  "black",
  "gray",
] as const;
export const LINK_REASONS = [
  "mentioned_by",
  "mentions",
  "relation_in",
  "relation_out",
  "connection",
  "anchored_here",
  "anchored_in",
  "board",
] as const;

export type CardType = (typeof CARD_TYPES)[number];
export type BoardKind = (typeof BOARD_KINDS)[number];
export type BoardTemplate = (typeof BOARD_TEMPLATES)[number];
export type EdgeColor = (typeof EDGE_COLORS)[number];
export type LinkReason = (typeof LINK_REASONS)[number];

const uuid = z.uuid();

// ---------------------------------------------------------------------------
// Lecturas
// ---------------------------------------------------------------------------
const card = z.object({
  type: z.enum(CARD_TYPES),
  id: uuid,
  title: z.string(),
  icon: z.string().nullish(),
  pageKind: z.enum(["page", "folder", "item", "ability"]).optional(),
  boardKind: z.enum(BOARD_KINDS).optional(),
});

/** Solo llega al GM sin «Ver como…». */
const manage = z.object({
  visibility: z.enum(["gm", "all", "custom"]),
  visibleTo: z.array(uuid),
});

const boardSummary = z.object({
  id: uuid,
  kind: z.enum(BOARD_KINDS),
  name: z.string(),
  template: z.enum(BOARD_TEMPLATES),
  manage: manage.optional(),
});

export const boardListSchema = z.array(boardSummary);

export const boardViewSchema = z.object({
  board: boardSummary,
  nodes: z.array(
    z.object({
      id: uuid,
      x: z.number(),
      y: z.number(),
      card: card.nullable(),
      note: z.string().nullable(),
      manage: manage.optional(),
    }),
  ),
  edges: z.array(
    z.object({
      id: uuid,
      source: uuid,
      target: uuid,
      label: z.string(),
      color: z.enum(EDGE_COLORS),
      directed: z.boolean(),
      /** Vínculo de la plantilla de un árbol; null en un lienzo. */
      type: z.string().nullable(),
      bothWays: z.boolean(),
      manage: manage.optional(),
    }),
  ),
});

export const pageAnchorsSchema = z.array(
  z.object({
    id: uuid,
    card,
    manage: manage.extend({ createdBy: uuid.nullable() }).optional(),
  }),
);

export const pageLinksSchema = z.array(
  z.object({
    reason: z.enum(LINK_REASONS),
    card,
    /** Nombre de la propiedad (relación) o etiqueta (conexión). */
    label: z.string().nullable(),
    color: z.enum(EDGE_COLORS).nullable(),
    directed: z.boolean().nullable(),
    direction: z.enum(["in", "out"]).nullable(),
  }),
);

export type Card = z.infer<typeof card>;
export type BoardSummary = z.infer<typeof boardSummary>;
export type BoardView = z.infer<typeof boardViewSchema>;
export type BoardNode = BoardView["nodes"][number];
export type BoardEdge = BoardView["edges"][number];
export type PageAnchor = z.infer<typeof pageAnchorsSchema>[number];
export type PageLink = z.infer<typeof pageLinksSchema>[number];

// ---------------------------------------------------------------------------
// Entradas
// ---------------------------------------------------------------------------
const name = z.string().trim().min(1).max(120);
const note = z.string().trim().min(1).max(2000);
const coord = z.number().min(-100000).max(100000); // rechaza NaN e infinitos

export const idInput = uuid;
export const visibilityInput = z.object({
  visibility: z.enum(["gm", "all", "custom"]),
  visibleTo: z.array(uuid).max(50).default([]),
});

export const createBoardInput = z
  .object({
    kind: z.enum(BOARD_KINDS),
    name,
    template: z.enum(BOARD_TEMPLATES).default("blank"),
  })
  .refine((v) => v.kind === "tree" || v.template === "blank");

export const updateBoardInput = z
  .object({ name: name.optional(), template: z.enum(BOARD_TEMPLATES).optional() })
  .refine((v) => v.name !== undefined || v.template !== undefined);

export const destinationInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("page"), pageId: uuid }),
  // `id`: el que ya eligió quien dibuja (para que «deshacer» devuelva el mismo nodo)
  z.object({ type: z.literal("board"), boardId: uuid, x: coord, y: coord, id: uuid.optional() }),
]);

export const placedInput = z.discriminatedUnion("type", [
  z.object({ type: z.enum(CARD_TYPES), id: uuid }),
  z.object({ type: z.literal("note"), text: note }),
]);

export const moveNodesInput = z
  .array(z.object({ id: uuid, x: coord, y: coord }))
  .min(1)
  .max(500);

export const nodeIdsInput = z.array(uuid).min(1).max(500);

export const editNodeInput = z
  .object({ note: note.optional(), visibility: visibilityInput.optional() })
  .refine((v) => v.note !== undefined || v.visibility !== undefined);

const edgeFields = {
  label: z.string().trim().max(60).default(""),
  color: z.enum(EDGE_COLORS).default("gold"),
  directed: z.boolean().default(false),
  type: z.string().trim().min(1).max(30).nullable().default(null),
  bothWays: z.boolean().default(false),
};

export const connectInput = z
  .object({
    id: uuid.optional(),
    from: uuid,
    to: uuid,
    ...edgeFields,
    visibility: visibilityInput.optional(),
  })
  .refine((v) => v.from !== v.to && (v.directed || !v.bothWays));

export const updateEdgeInput = z.object({
  label: z.string().trim().max(60).optional(),
  color: z.enum(EDGE_COLORS).optional(),
  directed: z.boolean().optional(),
  type: z.string().trim().min(1).max(30).nullable().optional(),
  bothWays: z.boolean().optional(),
  visibility: visibilityInput.optional(),
  /** Invierte la dirección. */
  swap: z.boolean().optional(),
});

export type Destination = z.input<typeof destinationInput>;
export type Placed = z.input<typeof placedInput>;
export type VisibilityInput = z.input<typeof visibilityInput>;
