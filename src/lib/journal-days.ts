// Los días de la historia dentro del diario. Un capítulo es una sección del cuaderno y un día es un
// desplegable (o un título con lo que le sigue) de primer nivel que empieza con «Día», o una
// sección entera que se titula así. Nada se guarda aparte: sale de lo que el jugador escribió, así
// los diarios que ya existen funcionan sin tocarlos.

import { docOf, plainText } from "@/lib/blocks/plain-text";

export type DayBlock = {
  id: string;
  type: string;
  content: Record<string, unknown>;
  children: DayBlock[];
};

export type Segment<T extends DayBlock> =
  | { kind: "rest"; blocks: T[] }
  | { kind: "day"; key: string; title: string; number: number | null; blocks: T[]; body: T[] };

export type DaySegment<T extends DayBlock> = Extract<Segment<T>, { kind: "day" }>;

/** La clave del día cuando es la sección entera. */
export const SECTION_DAY_KEY = "section";

const fold = (text: string) => text.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** «Día» seguido de algo: «Día 45», «día X». «Diario» o «Día» a secas no lo son. */
export function isDayTitle(title: string): boolean {
  return /^dia\s+[\p{L}\p{N}]/u.test(fold(title));
}

export function dayNumber(title: string): number | null {
  const match = /^dia\s+(\d+)/.exec(fold(title));
  return match ? Number(match[1]) : null;
}

export function blockTitle(block: DayBlock): string {
  return plainText(docOf(block.content)).trim();
}

const headingLevel = (block: DayBlock): number | null => {
  const match = /^heading_(\d)$/.exec(block.type);
  return match ? Number(match[1]) : null;
};

const isDayBlock = (block: DayBlock) =>
  (block.type === "toggle" || headingLevel(block) !== null) && isDayTitle(blockTitle(block));

/** Reparte los bloques de primer nivel en días y lo demás, sin cambiar el orden. */
export function splitDays<T extends DayBlock>(blocks: readonly T[]): Segment<T>[] {
  const segments: Segment<T>[] = [];
  let index = 0;
  while (index < blocks.length) {
    const block = blocks[index]!;
    if (!isDayBlock(block)) {
      const last = segments.at(-1);
      if (last?.kind === "rest") last.blocks.push(block);
      else segments.push({ kind: "rest", blocks: [block] });
      index += 1;
      continue;
    }
    const title = blockTitle(block);
    const level = headingLevel(block);
    let end = index + 1;
    // Un título se lleva lo que le sigue, hasta otro día o un título de su nivel o mayor
    if (level !== null) {
      while (end < blocks.length) {
        const next = blocks[end]!;
        const nextLevel = headingLevel(next);
        if (isDayBlock(next) || (nextLevel !== null && nextLevel <= level)) break;
        end += 1;
      }
    }
    const own = blocks.slice(index, end);
    segments.push({
      kind: "day",
      key: block.id,
      title,
      number: dayNumber(title),
      blocks: own,
      body: level === null ? (block.children as T[]) : own.slice(1),
    });
    index = end;
  }
  return segments;
}

/** ¿El primer bloque ya es «el día» de una sección con ese mismo título? (ida y vuelta sin envolver) */
function ownDayBlock<T extends DayBlock>(title: string, blocks: readonly T[]): T | null {
  const first = blocks[0];
  if (!first || !isDayBlock(first) || fold(blockTitle(first)) !== fold(title)) return null;
  return first.type !== "toggle" || blocks.length === 1 ? first : null;
}

export type SectionDays<T extends DayBlock> = {
  /** La sección entera es un día («Día 1»). */
  isDay: boolean;
  isChapter: boolean;
  segments: Segment<T>[];
};

const isChapterTitle = (title: string) => /^capitulo\b/.test(fold(title));

export function analyzeSection<T extends DayBlock>(
  title: string,
  blocks: readonly T[],
): SectionDays<T> {
  if (isDayTitle(title)) {
    const own = ownDayBlock(title, blocks);
    const body = !own
      ? [...blocks]
      : own.type === "toggle"
        ? (own.children as T[])
        : blocks.slice(1);
    return {
      isDay: true,
      isChapter: false,
      segments: [
        {
          kind: "day",
          key: SECTION_DAY_KEY,
          title: title.trim(),
          number: dayNumber(title),
          blocks: [...blocks],
          body,
        },
      ],
    };
  }
  const segments = splitDays(blocks);
  return {
    isDay: false,
    isChapter: isChapterTitle(title) || segments.some((segment) => segment.kind === "day"),
    segments,
  };
}

/** Por número de día; los que no tienen número van al final, en el orden en que estaban. */
export function sortDays<T extends { number: number | null }>(days: readonly T[]): T[] {
  return [...days].sort((a, b) => {
    if (a.number === null || b.number === null) {
      return Number(a.number === null) - Number(b.number === null);
    }
    return a.number - b.number;
  });
}

export function nextDayNumber(numbers: readonly (number | null)[]): number {
  return Math.max(0, ...numbers.map((number) => number ?? 0)) + 1;
}

/** El número que sigue: el mayor «Capítulo N», o la cantidad de capítulos si no tienen número. */
export function nextChapterNumber(chapterTitles: readonly string[]): number {
  const numbers = chapterTitles.map((title) =>
    Number(/^capitulo\s+(\d+)/.exec(fold(title))?.[1] ?? 0),
  );
  return Math.max(chapterTitles.length, ...numbers) + 1;
}

/**
 * Un capítulo nuevo tiene que reconocerse aunque todavía no tenga días: si lo escrito no empieza
 * con «Capítulo», se le antepone (`prefix` es «Capítulo 3»).
 */
export function chapterTitle(input: string, prefix: string): string {
  const name = input.trim();
  if (!name) return prefix;
  return (isChapterTitle(name) ? name : `${prefix}: ${name}`).slice(0, 200);
}

export type MovePlan<T extends DayBlock> = {
  /** Los bloques de primer nivel que se mueven, en orden. */
  blocks: T[];
  /** Si hay que meterlos en un desplegable nuevo (una sección suelta que era un día). */
  wrapTitle: string | null;
  title: string;
  wholeSection: boolean;
};

/** Qué hay que mover para llevarse un día de una sección (null si ya no está). */
export function planMove<T extends DayBlock>(
  sectionTitle: string,
  blocks: readonly T[],
  dayKey: string,
): MovePlan<T> | null {
  const section = analyzeSection(sectionTitle, blocks);
  const day = section.segments.find(
    (segment): segment is DaySegment<T> => segment.kind === "day" && segment.key === dayKey,
  );
  if (!day) return null;
  return {
    blocks: day.blocks,
    wrapTitle: section.isDay && !ownDayBlock(sectionTitle, blocks) ? day.title : null,
    title: day.title,
    wholeSection: section.isDay,
  };
}

/**
 * Quién gana y quién pierde al pasar algo de una sección a otra (nombres de con quién se
 * comparten; vacío: privada). Si alguien gana acceso, hay que preguntar antes.
 */
export function audienceChange(source: readonly string[], target: readonly string[]) {
  return {
    gains: target.some((name) => !source.includes(name)),
    readers: [...target],
    lose: source.filter((name) => !target.includes(name)),
  };
}
