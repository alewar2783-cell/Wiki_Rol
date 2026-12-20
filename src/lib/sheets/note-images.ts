// Las imágenes de las notas de una ficha, en orden: la pestaña Información las muestra como la
// galería «Aspecto» y el Resumen usa la primera como imagen de su tarjeta.

export type NoteImage = { assetId: string; caption: string };

type BlockLike = { type: string; content: Record<string, unknown>; children: unknown[] };

export function noteImages(blocks: BlockLike[]): NoteImage[] {
  return blocks.flatMap((block) => [
    ...(block.type === "image" && typeof block.content.asset_id === "string"
      ? [
          {
            assetId: block.content.asset_id,
            caption: typeof block.content.caption === "string" ? block.content.caption : "",
          },
        ]
      : []),
    ...noteImages(block.children as BlockLike[]),
  ]);
}
