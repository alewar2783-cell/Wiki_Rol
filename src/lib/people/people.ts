import { fold } from "@/lib/panels/sort";
import { fieldDisplay, sheetVariables, type SheetView } from "@/lib/sheets/variables";

// La pantalla Personajes, sin React ni servidor: qué va en cada tarjeta y cómo se agrupan.

export type Life = { label: string; current: number; max: number };

export type Person = {
  id: string;
  name: string;
  href: string;
  /** La línea chica: quién lo juega y su clase. */
  note: string;
  image: string | null;
  life: Life | null;
  /** Solo para el GM: los jugadores no lo ven. */
  hidden: boolean;
};

export type PeopleGroup = {
  key: string;
  kind: "playthrough" | "mine" | "npc";
  title: string;
  people: Person[];
  /** Carpetas adentro del grupo. */
  folders: { id: string; title: string; people: Person[] }[];
};

const LIFE_KEY = /^(vida|hp|pv|salud)/;
const CLASS_KEY = /^clase/;

const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

/** La vida de una ficha, si tiene un recurso que se llame así y se puede calcular. */
export function sheetLife(sheet: SheetView): Life | null {
  const field = sheet.fields.find((one) => one.kind === "resource" && LIFE_KEY.test(one.key));
  if (!field) return null;
  const current = number(field.value.current);
  let max = number(field.value.max);
  if (field.formula) {
    const result = sheetVariables(sheet.fields)[`${field.key}_max`];
    max = result?.ok ? number(result.value) : null;
  }
  return current === null || max === null || max <= 0 ? null : { label: field.label, current, max };
}

/** La clase escrita en la ficha; vacía si no tiene o si quien mira no la ve (la base no la manda). */
export function sheetClass(sheet: SheetView): string {
  const field = sheet.fields.find((one) => one.kind === "text" && CLASS_KEY.test(one.key));
  const shown = field ? fieldDisplay(field, {}) : null;
  return shown?.kind === "value" ? shown.text.trim() : "";
}

export type SheetEntry = {
  sheet: SheetView;
  playthroughId: string;
  playthroughName: string;
  person: Person;
};

/** Por partida, con la que está en curso primero y las demás por nombre. */
export function byPlaythrough(
  entries: SheetEntry[],
  currentId: string | null,
  title: (name: string, isCurrent: boolean) => string,
): PeopleGroup[] {
  const groups = [...Map.groupBy(entries, (one) => one.playthroughId)].map(([id, list]) => ({
    id,
    name: list[0]?.playthroughName ?? "",
    people: list.map((one) => one.person),
  }));
  const isCurrent = (id: string) => Number(id === currentId);
  return groups
    .sort((a, b) => isCurrent(b.id) - isCurrent(a.id) || a.name.localeCompare(b.name, "es"))
    .map((one) => ({
      key: one.id,
      kind: "playthrough",
      title: title(one.name, one.id === currentId),
      people: one.people,
      folders: [],
    }));
}

const NPC_FOLDERS = new Set(["personajes", "npc", "npcs"]);

/**
 * La carpeta de la Wiki donde están los personajes que no tienen ficha. La base no marca cuál es: como con el lienzo del
 * mundo, vale el nombre.
 */
export function npcFolder<T extends { title: string; children: T[] }>(tree: T[]): T | null {
  return (
    tree.find((node) => node.children.length > 0 && NPC_FOLDERS.has(fold(node.title.trim()))) ??
    tree.find((node) => NPC_FOLDERS.has(fold(node.title.trim()))) ??
    null
  );
}

/** Las páginas de una carpeta: las sueltas y, aparte, las de cada subcarpeta (con todo lo que tenga adentro). */
export function folderPeople<T extends { id: string; title: string; kind: string; children: T[] }>(
  root: T,
): { loose: T[]; folders: { id: string; title: string; pages: T[] }[] } {
  const pages = (nodes: T[]): T[] =>
    nodes.flatMap((node) => (node.kind === "folder" ? pages(node.children) : [node]));
  return {
    loose: root.children.filter((node) => node.kind !== "folder"),
    folders: root.children
      .filter((node) => node.kind === "folder")
      .map((node) => ({ id: node.id, title: node.title, pages: pages(node.children) }))
      .filter((one) => one.pages.length > 0),
  };
}

export const groupSize = (group: PeopleGroup) =>
  group.people.length + group.folders.reduce((sum, one) => sum + one.people.length, 0);

/** Lo que coincide con lo escrito (sin tildes ni mayúsculas); los grupos que quedan vacíos no se muestran. */
export function searchPeople(groups: PeopleGroup[], query: string): PeopleGroup[] {
  const needle = fold(query.trim());
  const match = (list: Person[]) => list.filter((one) => fold(one.name).includes(needle));
  return groups
    .map((group) => ({
      ...group,
      people: match(group.people),
      folders: group.folders
        .map((one) => ({ ...one, people: match(one.people) }))
        .filter((one) => one.people.length > 0),
    }))
    .filter((group) => groupSize(group) > 0);
}
