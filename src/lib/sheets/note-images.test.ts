import { describe, expect, it } from "vitest";
import { noteImages } from "./note-images";

describe("noteImages", () => {
  it("junta las imágenes en orden, también las de adentro, con su epígrafe", () => {
    const blocks = [
      { type: "paragraph", content: { rich: {} }, children: [] },
      { type: "image", content: { asset_id: "a1", caption: "De cuerpo entero" }, children: [] },
      {
        type: "toggle",
        content: {},
        children: [{ type: "image", content: { asset_id: "a2" }, children: [] }],
      },
    ];
    expect(noteImages(blocks)).toEqual([
      { assetId: "a1", caption: "De cuerpo entero" },
      { assetId: "a2", caption: "" },
    ]);
  });
});
