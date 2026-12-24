import { useEffect, useLayoutEffect } from "react";
import { letterId } from "@/lib/offline/letters";
import type { CopyLook } from "@/lib/offline/own-copy";
import { useImage } from "./blocks";
import { readSaved, type Saved } from "./data";

// Los colores, las letras y la imagen del mundo (T6e): los trae la copia de la ficha, y valen para todo lo de ese mundo.
// Sin ficha guardada, o antes de cargarla, se ve con los de fábrica (src/styles/theme-tokens.css).

/** El de ese mundo; en el inicio (`null`), el del único mundo que haya. */
export function lookFor(saved: Saved, worldSlug: string | null): CopyLook | null {
  const worlds = new Set(
    [
      ...saved.pages,
      ...[...saved.sheets, ...saved.journals].map((row): { worldSlug: string } => row.copy),
    ].map((one) => one.worldSlug),
  );
  const world = worldSlug ?? (worlds.size === 1 ? [...worlds][0] : null);
  return saved.sheets.find((row) => row.copy.worldSlug === world)?.copy.look ?? null;
}

// Solo cifras, delante de otra letra (fontVar): no lleva respaldo, que taparía a esa, ni decide el alto del renglón
const DIGITS = "wiki-numeros";
const loaded = new Set<string>();
async function loadLetter(font: string) {
  if (loaded.has(font)) return;
  loaded.add(font);
  const row = await readSaved(letterId(font));
  if (!row) return;
  const face = new FontFace(`letra ${font}`, await row.blob.arrayBuffer(), {
    weight: row.weight ?? "400",
    ...(font === DIGITS ? { unicodeRange: "U+30-39" } : {}),
  });
  document.fonts.add(await face.load());
}

export function useLook(look: CopyLook | null) {
  useLayoutEffect(() => {
    if (!look) return;
    const { style } = document.documentElement;
    const vars = {
      ...look.vars,
      ...Object.fromEntries(
        look.fonts
          .filter((font) => font !== DIGITS)
          .map((font, index) => [
            `--font-${font}`,
            `"letra ${font}", ${index === 0 ? "Georgia, serif" : "system-ui, sans-serif"}`,
          ]),
      ),
    };
    for (const [name, value] of Object.entries(vars)) style.setProperty(name, value);
    return () => {
      for (const name of Object.keys(vars)) style.removeProperty(name);
    };
  }, [look]);
  useEffect(() => {
    // (una letra que no se puede leer deja la del sistema)
    for (const font of look?.fonts ?? []) loadLetter(font).catch(() => {});
  }, [look]);
  const scene = useImage(look?.scene ?? null);
  useEffect(() => {
    if (!scene) return;
    const { style } = document.documentElement;
    style.setProperty("--wiki-bg-image", `url("${scene}")`);
    style.setProperty("--wiki-scene-blur", "28px");
    return () => {
      style.removeProperty("--wiki-bg-image");
      style.removeProperty("--wiki-scene-blur");
    };
  }, [scene]);
}
