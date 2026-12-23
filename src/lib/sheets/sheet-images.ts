// Las imágenes de una ficha cuando no se eligieron a mano. Lo importado de Notion u Obsidian deja las
// fotos en las páginas que cuelgan de la ficha (la página principal del personaje, «Información», las
// invocaciones…), no en las notas de la ficha. De ahí salen el retrato, la portada, la imagen de cada
// tarjeta del Resumen y la galería «Aspecto».

import type { FixedTabKey } from "./tabs";

export type SubpageImage = {
  assetId: string;
  caption: string;
  /** Los títulos de las carpetas y páginas desde debajo de la ficha hasta la página de la imagen. */
  path: string[];
  /** El título más cercano que tiene arriba en su página: dice de qué habilidad u objeto es. */
  heading: string;
  width: number | null;
  height: number | null;
};

export type SheetImagePick = {
  portraitId: string | null;
  coverId: string | null;
  /** La imagen de la tarjeta de cada pestaña en el Resumen. */
  sections: Partial<Record<FixedTabKey, string>>;
  /** Las de la galería «Aspecto»: las de la parte de información del personaje. */
  galleryIds: string[];
};

const SECTION_WORDS: [FixedTabKey, RegExp][] = [
  ["trasfondo", /informaci|basica|aspecto|trasfondo|historia|personalidad/],
  ["stats", /estadistic|atributo|stats/],
  ["habilidades", /habilidad|hechizo|rasgo|magia/],
  ["inventario", /inventario|objeto|equipo|mochila/],
  ["diario", /diario|bitacora/],
  ["notas", /nota/],
];

// Carpetas de OTROS: los personajes, el bestiario… Sus fotos no son del personaje de la ficha
const OTHERS = /\b(personajes|npcs?|bestiario|criaturas|enemigos|aliados|companeros)\b/;

const normal = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** La pestaña a la que pertenece una imagen según dónde está (la carpeta más cercana que la nombra). */
export function sectionOf(path: string[]): FixedTabKey | null {
  for (let i = path.length - 1; i >= 0; i--) {
    const title = normal(path[i]!);
    // La carpeta de la mudanza («Traer mis notas de Obsidian…») no dice de qué es la imagen
    if (i === 0 && /^traer mis /.test(title)) continue;
    const hit = SECTION_WORDS.find(([, words]) => words.test(title));
    if (hit) return hit[0];
  }
  return null;
}

const isTall = (image: SubpageImage) =>
  image.width !== null && image.height !== null && image.height >= image.width * 1.15;
const isWide = (image: SubpageImage) =>
  image.width !== null && image.height !== null && image.width >= image.height * 1.3;

/** Si la imagen está en la carpeta de otros personajes o criaturas. */
export const isOthers = (image: SubpageImage) =>
  image.path.some((title) => OTHERS.test(normal(title)));

/**
 * Elige las imágenes de la ficha. `images` viene en el orden del árbol (lo más cerca de la ficha
 * primero); `portraitId` y `coverId` son los elegidos a mano, que siempre ganan.
 */
export function pickSheetImages(
  all: SubpageImage[],
  portraitId: string | null,
  coverId: string | null = null,
): SheetImagePick {
  const images = all.filter((image) => !isOthers(image));
  const section = new Map(images.map((image) => [image.assetId, sectionOf(image.path)]));
  // Las de la página principal del personaje (sin sección) van antes que las de la información
  const personal = [
    ...images.filter((image) => section.get(image.assetId) === null),
    ...images.filter((image) => section.get(image.assetId) === "trasfondo"),
  ];
  const portrait =
    portraitId ?? (personal.find(isTall) ?? personal[0] ?? images.find(isTall))?.assetId ?? null;
  const cover =
    coverId ??
    images.find((image) => image.assetId !== portrait && isWide(image) && personal.includes(image))
      ?.assetId ??
    images.find((image) => image.assetId !== portrait && isWide(image))?.assetId ??
    null;
  const used = new Set([portrait, cover]);
  const sections: Partial<Record<FixedTabKey, string>> = {};
  for (const [tab] of SECTION_WORDS) {
    const own = images.filter((image) => section.get(image.assetId) === tab);
    const choice = own.find((image) => !used.has(image.assetId)) ?? own[0];
    if (choice) {
      sections[tab] = choice.assetId;
      used.add(choice.assetId);
    }
  }
  // Las tarjetas sin imagen propia usan las del personaje que sobran (la de información primero)
  const spares = personal.filter((image) => !used.has(image.assetId));
  for (const [tab] of SECTION_WORDS) {
    if (sections[tab]) continue;
    const spare = spares.shift();
    if (!spare) break;
    sections[tab] = spare.assetId;
  }
  return {
    portraitId: portrait,
    coverId: cover,
    sections,
    galleryIds: images
      .filter((image) => section.get(image.assetId) === "trasfondo")
      .map((image) => image.assetId),
  };
}

/**
 * La imagen de cada habilidad u objeto que tiene una: la primera que aparece bajo un título con su
 * nombre (así quedan las invocaciones importadas: el título, la foto y después el texto).
 */
export function matchEntityImages(
  images: SubpageImage[],
  names: { id: string; name: string }[],
): Record<string, string> {
  const byHeading = new Map<string, string>();
  for (const image of images) {
    const key = normal(image.heading).trim();
    if (key && !byHeading.has(key)) byHeading.set(key, image.assetId);
  }
  const found: Record<string, string> = {};
  for (const { id, name } of names) {
    const assetId = byHeading.get(normal(name).trim());
    if (assetId) found[id] = assetId;
  }
  return found;
}
