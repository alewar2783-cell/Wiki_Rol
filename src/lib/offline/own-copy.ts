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
  id: string;
  key: string;
  label: string;
  kind: SheetFieldKind;
  unit?: string;
  /** Para cambiarlo sin conexión (T6c): de a cuánto, si es una moneda y si puede quedar bajo 0. */
  step?: number;
  coin?: true;
  negative?: true;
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
  id: string;
  name: string;
  equipped: boolean;
  quantity: number;
  uses: number | null;
  types: string[];
  rarity: string | null;
  grade: number | null;
  /** Solo un espacio que ve en su ficha. */
  slot: string | null;
  slotCost: number;
  description: string;
  /** Lo que se cambia con internet: una descripción con enlaces, o un espacio que ya no está en su ficha. */
  fixed?: ("description" | "slot_key")[];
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
  /** Las listas del molde para elegir. */
  itemOptions: { types: string[]; rarities: string[]; graded: string[] };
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
