import type { SheetFieldKind, SheetModuleGroup } from "@/lib/sheets/definition";
import type { EffectStep } from "@/lib/sheets/effect-steps";
import type { CopyBlock } from "./reading-copy-shape";

// La forma de las copias de mi ficha y mi diario (T6a). Solo tipos: los comparten el servidor, que las arma
// (sheet-copy.ts, journal-copy.ts), y la app sin conexión, que las dibuja. Si cambia algo, sube OWN_FORMAT en policy.ts.

type OwnBase = {
  id: string;
  worldName: string;
  worldSlug: string;
  /** El personaje. */
  name: string;
  playthrough: string;
  /** Su dirección, para volver a la pantalla de verdad. */
  path: string;
};

/** Un campo de la ficha, sin resolver: los números se calculan en el dispositivo con el mismo motor (src/engines). */
export type SheetCopyField = {
  key: string;
  label: string;
  kind: SheetFieldKind;
  unit?: string;
  value: Record<string, unknown>;
  formula: string | null;
};
export type SheetCopyModule = {
  id: string;
  label: string;
  group: SheetModuleGroup;
  fields: SheetCopyField[];
};
export type SheetCopyItem = {
  name: string;
  equipped: boolean;
  quantity: number;
  uses: number | null;
  /** Los tipos sin adornos (para las pestañas propias) y como se leen («Reliquia 3,5»). */
  types: string[];
  typeLabels: string[];
  rarity: string | null;
  slot: string | null;
  description: string;
  notes: CopyBlock[];
};
export type SheetCopyAbility = {
  name: string;
  category: string | null;
  level: number | null;
  range: string | null;
  uses: { current: number; max: number } | null;
  active: boolean;
  costs: string;
  description: string;
  notes: CopyBlock[];
};
export type SheetCopyTabBlock =
  | { kind: "page"; title: string; blocks: CopyBlock[] }
  | { kind: "abilities"; title: string; category: string | null }
  | { kind: "objects"; title: string; itemType: string | null }
  | { kind: "module"; title: string; moduleId: string }
  | { kind: "text"; title: string; text: string }
  | { kind: "checklist"; title: string; items: { text: string; done: boolean }[] }
  | { kind: "counters"; title: string; items: { label: string; value: number }[] };

export type SheetCopy = OwnBase & {
  portrait: string | null;
  modules: SheetCopyModule[];
  /** Los nombres que usan sus fórmulas y no puede ver: la pantalla también dice «oculto» ahí. */
  locked: string[];
  /**
   * Los efectos que están actuando, ya sin de dónde vienen: con esto da el mismo número que en la web, y ninguno se
   * distingue de otro (la web marca algunos como «Efecto oculto»; la copia no lleva ni eso).
   */
  effects: { steps: EffectStep[]; lines: { target: string; step: string; value: number }[] };
  temps: string[];
  items: SheetCopyItem[];
  categories: string[];
  abilities: SheetCopyAbility[];
  tabs: { name: string; blocks: SheetCopyTabBlock[] }[];
  notes: CopyBlock[];
};

export type JournalChapterCopy = {
  id: string;
  title: string;
  createdAt: string;
  session: string | null;
  /** Lo comparte con algún compañero. */
  shared: boolean;
  blocks: CopyBlock[];
};
/** `participation`: con qué personaje se escribe (T6b). */
export type JournalCopy = OwnBase & { participation: string; chapters: JournalChapterCopy[] };

/** Lo que responden /sin-internet/ficha y /sin-internet/diario. */
export type OwnAnswer<T> = { account: string; format: number; version: string; copies: T[] };
