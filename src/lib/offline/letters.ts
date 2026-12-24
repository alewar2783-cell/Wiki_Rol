// Las letras del tema en el dispositivo (T6e). La web ya las tiene: se busca el archivo en sus propios estilos y se guarda al
// lado de las imágenes, con un id que no es el de ninguna.

const PREFIX = "letra:";
export const letterId = (font: string) => `${PREFIX}${font}`;
/** Qué letra es; null si es una imagen. */
export const letterOf = (id: string) => (id.startsWith(PREFIX) ? id.slice(PREFIX.length) : null);

/** `weight`: los grosores que trae el archivo. */
export type Letter = { blob: Blob; weight: string };

/** El archivo con las letras de nuestro alfabeto (o el de solo cifras); los otros son de alfabetos que no se usan. */
const OURS = /U\+(0{0,4}-0{0,2}FF|\?\?|30-39)/i;

const bare = (family: string) => family.trim().replace(/^["']|["']$/g, "");

function faces(family: string): { rule: CSSFontFaceRule; base: string }[] {
  return [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].flatMap((rule) =>
        rule instanceof CSSFontFaceRule &&
        bare(rule.style.getPropertyValue("font-family")) === family
          ? [{ rule, base: sheet.href ?? document.baseURI }]
          : [],
      );
    } catch {
      return []; // (una hoja de otro sitio no se deja leer)
    }
  });
}

/** El archivo de una letra del tema; null si no se encontró: sin ella se usa una del sistema. */
export async function readLetter(font: string): Promise<Letter | null> {
  const names = getComputedStyle(document.documentElement).getPropertyValue(`--font-${font}`);
  const found = faces(bare(names.split(",")[0] ?? "")).filter(({ rule }) => {
    const range = rule.style.getPropertyValue("unicode-range");
    return (!range || OURS.test(range)) && rule.style.getPropertyValue("font-style") !== "italic";
  });
  const [first] = found;
  const url = first && /url\(["']?([^"')]+)/.exec(first.rule.style.getPropertyValue("src"))?.[1];
  if (!url) return null;
  try {
    const response = await fetch(new URL(url, first.base));
    if (!response.ok) return null;
    return {
      blob: await response.blob(),
      weight: first.rule.style.getPropertyValue("font-weight") || "400",
    };
  } catch {
    return null;
  }
}
