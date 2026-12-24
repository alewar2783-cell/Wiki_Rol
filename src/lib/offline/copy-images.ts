import type { JournalCopy, SheetCopy } from "./own-copy";
import type { CopyBlock, CopyContent } from "./reading-copy-shape";

// Las imágenes que nombra cada copia, en el orden en que conviene bajarlas, y cuánto van a ocupar (T6a y T6e). Lo usan el
// dispositivo, que las baja, y el servidor, que dice el tamaño antes de bajar nada.

/** El lado más largo de una imagen guardada. */
export const MAX_IMAGE_SIDE = 1000;
/** Lo que ocupa cada píxel de una foto guardada como la guarda shrink-image.ts. */
const BYTES_PER_PIXEL = 0.2;

export type ImageWeight = { id: string; bytes: number };

export function copyImages(blocks: readonly CopyBlock[]): string[] {
  return blocks.flatMap((block) => [
    ...(block.asset ? [block.asset] : []),
    ...copyImages(block.children ?? []),
  ]);
}

export const pageImages = (copy: Pick<CopyContent, "pictures" | "blocks">): string[] => [
  ...(copy.pictures ?? []).map((picture) => picture.asset),
  ...copyImages(copy.blocks),
];

export function sheetImages(copy: SheetCopy): string[] {
  return [
    ...[copy.portrait, copy.cover, copy.look.scene].filter((id) => id !== null),
    ...[...copy.abilities, ...copy.items].flatMap((one) => (one.image ? [one.image] : [])),
    ...copyImages(copy.notes),
    ...copy.tabs.flatMap((tab) =>
      tab.blocks.flatMap((block) => (block.kind === "page" ? copyImages(block.blocks) : [])),
    ),
    ...copy.items.flatMap((item) => copyImages(item.notes)),
    ...copy.abilities.flatMap((ability) => copyImages(ability.notes)),
  ];
}

/** Lo último del diario, primero: si no entran todas, faltan las viejas. */
export const journalImages = (copy: JournalCopy): string[] =>
  [...copy.chapters].reverse().flatMap((chapter) => copyImages(chapter.blocks));

/** Cuánto va a ocupar una imagen guardada, más o menos: una grande se achica; una chica queda como mucho igual. */
export function savedWeight(image: {
  bytes: number;
  width: number | null;
  height: number | null;
}): number {
  const width = image.width ?? MAX_IMAGE_SIDE;
  const height = image.height ?? MAX_IMAGE_SIDE;
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height, 1));
  return Math.min(image.bytes, Math.round(width * height * scale * scale * BYTES_PER_PIXEL));
}

/** Cuánto suman, sin contar dos veces la que está en varios lados. */
export const totalWeight = (images: readonly ImageWeight[]): number =>
  [...new Map(images.map((image) => [image.id, image.bytes])).values()].reduce(
    (sum, bytes) => sum + bytes,
    0,
  );
