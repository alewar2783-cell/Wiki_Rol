import type { SheetFieldKind, SheetModuleGroup } from "@/lib/sheets/definition";
import type { AbilityCost, AbilityRecovery } from "@/lib/sheets/abilities";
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
  /** Cómo se ve un recurso (sin esto, una barra) y de qué color. */
  display?: "pips" | "boxes" | "counter";
  color?: string;
  value: Record<string, unknown>;
  formula: string | null;
};
export type SheetCopyModule = {
  id: string;
  key: string;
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
  image?: string;
  /** Lo que se cambia con internet: una descripción con enlaces, o un espacio que ya no está en su ficha. */
  fixed?: ("description" | "slot_key")[];
  notes: CopyBlock[];
};
/** Con los nombres que usa la base (update_sheet_ability): lo que se cambia sin conexión viaja igual. */
export type SheetCopyAbility = {
  id: string;
  name: string;
  category: string | null;
  level: number | null;
  rangeText: string | null;
  usesMax: number | null;
  usesCurrent: number | null;
  recovery: AbilityRecovery;
  isActive: boolean;
  /** Solo los que apuntan a algo que ve en su ficha. */
  costs: AbilityCost[];
  /** Al usarla deja un efecto temporal: se puede usar aunque no cueste nada. */
  leaves?: true;
  description: string;
  image?: string;
  /** Lo que se cambia con internet: una descripción con enlaces, o un costo que ya no está en su ficha. */
  fixed?: ("description" | "costs")[];
  notes: CopyBlock[];
};
export type SheetCopyTabBlock =
  | { kind: "page"; title: string; blocks: CopyBlock[] }
  | { kind: "abilities"; title: string; category: string | null }
  | { kind: "objects"; title: string; itemType: string | null }
  | { kind: "module"; title: string; moduleId: string }
  | { kind: "text"; title: string; text: string }
  | { kind: "checklist"; title: string; items: { text: string; done: boolean }[] }
  | { kind: "counters"; title: string; items: { label: string; value: number }[] }
  | { kind: "stages"; title: string; text: string; stages: SheetCopyStage[] };

/** Una etapa de una invocación (A10), con lo suyo; lo que conserva de las anteriores se lee en ellas. */
export type SheetCopyStage = {
  name: string;
  current: boolean;
  form: string;
  price: string;
  stats: { label: string; value: string }[];
  abilities: { name: string; text: string; passive: boolean }[];
};

/** Cómo se ve el mundo de la ficha (T6e): lo mismo que la web pone en su tema. */
export type CopyLook = {
  /** Las variables de color, forma y letra. */
  vars: Record<string, string>;
  /** Qué letras usan. */
  fonts: string[];
  /** La imagen del mundo, que va difusa de fondo. */
  scene: string | null;
};

export type SheetCopy = OwnBase & {
  /** Con qué personaje se tiran los dados (T6d). */
  participation: string;
  /** La guardó el GM: se lee, pero no se cambia ni se tira. */
  readOnly?: true;
  portrait: string | null;
  cover: string | null;
  look: CopyLook;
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
  /** Si una barra puede quedar bajo 0 al usar una habilidad: avisar, o no dejar. */
  abilityPolicy: "warn" | "block";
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
