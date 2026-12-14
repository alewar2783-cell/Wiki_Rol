import { z } from "zod";
import type { ColumnFilter, Sort } from "./table";

// Vistas de una colección (DB-08, DB-10): cómo se está mirando (tabla, galería o línea de tiempo, orden, filtro,
// agrupación, columnas escondidas, anchos, tarjetas) y cómo se guarda en collection_views.config.
// La búsqueda de texto no se guarda: es solo para el momento.

export const viewKinds = ["table", "gallery", "timeline"] as const;
export type ViewKind = (typeof viewKinds)[number];
export const cardSizes = ["s", "m", "l"] as const;
export type CardSize = (typeof cardSizes)[number];

const columnId = z.string().min(1).max(40);

export const viewConfigSchema = z.object({
  sort: z.object({ by: columnId, dir: z.enum(["asc", "desc"]) }).optional(),
  filter: z.object({ columnId, value: z.string().max(100) }).optional(),
  groupBy: columnId.optional(),
  hidden: z.array(columnId).max(100).optional(),
  widths: z.record(columnId, z.number().int().min(40).max(1000)).optional(),
  cardColumns: z.array(columnId).max(6).optional(),
  cardSize: z.enum(cardSizes).optional(),
  /** La columna «Fecha» de la línea de tiempo. */
  dateColumn: columnId.optional(),
});
export type ViewConfig = z.infer<typeof viewConfigSchema>;

/** Una vista guardada tal como llega (la configuración ya recortada para el jugador). */
export type SavedView = {
  id: string;
  name: string;
  kind: ViewKind;
  position: string;
  config: ViewConfig;
};

/** Cómo se está mirando la colección ahora mismo. */
export type ViewState = {
  kind: ViewKind;
  query: string;
  filter: ColumnFilter;
  sort: Sort | null;
  groupBy: string;
  hidden: string[];
  widths: Record<string, number>;
  /** null = las primeras columnas (por defecto). */
  cardColumns: string[] | null;
  cardSize: CardSize;
  /** "" = la primera columna de fecha. */
  dateColumn: string;
};

export const defaultViewState: ViewState = {
  kind: "table",
  query: "",
  filter: { columnId: "", value: "" },
  sort: null,
  groupBy: "",
  hidden: [],
  widths: {},
  cardColumns: null,
  cardSize: "m",
  dateColumn: "",
};

/** Lee la configuración guardada (lo que no se entiende se ignora). */
export function parseViewConfig(raw: unknown): ViewConfig {
  const parsed = viewConfigSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  // Si una parte está mal, se salva lo demás campo a campo
  const config: ViewConfig = {};
  if (raw && typeof raw === "object") {
    for (const [key, value] of Object.entries(raw)) {
      const field = viewConfigSchema.shape[key as keyof ViewConfig];
      const ok = field?.safeParse(value);
      if (ok?.success) Object.assign(config, { [key]: ok.data });
    }
  }
  return config;
}

export function stateFromView(view: SavedView | null): ViewState {
  if (!view) return defaultViewState;
  const { config } = view;
  return {
    ...defaultViewState,
    kind: view.kind,
    filter: config.filter ?? defaultViewState.filter,
    sort: config.sort ?? null,
    groupBy: config.groupBy ?? "",
    hidden: config.hidden ?? [],
    widths: config.widths ?? {},
    cardColumns: config.cardColumns ?? null,
    cardSize: config.cardSize ?? "m",
    dateColumn: config.dateColumn ?? "",
  };
}

/** Lo que se guarda de una vista (sin la búsqueda de texto ni los valores por defecto). */
export function configFromState(state: ViewState): ViewConfig {
  const config: ViewConfig = {};
  if (state.sort) config.sort = state.sort;
  if (state.filter.columnId && state.filter.value) config.filter = state.filter;
  if (state.groupBy) config.groupBy = state.groupBy;
  if (state.hidden.length) config.hidden = state.hidden;
  const widths = Object.fromEntries(
    Object.entries(state.widths).map(([key, width]) => [key, Math.round(width)]),
  );
  if (Object.keys(widths).length) config.widths = widths;
  if (state.cardColumns) config.cardColumns = state.cardColumns.slice(0, 6);
  if (state.cardSize !== "m") config.cardSize = state.cardSize;
  if (state.dateColumn) config.dateColumn = state.dateColumn;
  return config;
}

/** ¿Lo que se ve ahora es distinto de lo guardado en la vista? */
export function viewChanged(view: SavedView | null, state: ViewState): boolean {
  if (!view) return false;
  return (
    view.kind !== state.kind ||
    JSON.stringify(parseViewConfig(view.config)) !== JSON.stringify(configFromState(state))
  );
}
