import { describe, expect, it } from "vitest";
import { CARD_TYPE_IDS, cardChoices } from "./card-types";

const templates = [
  { id: "t1", name: " personaje ", icon: null },
  { id: "t2", name: "Taberna", icon: null },
];

describe("cardChoices", () => {
  it("une cada tipo con la plantilla del mismo nombre, sin mirar mayúsculas ni espacios", () => {
    const choices = cardChoices(templates);
    expect(choices.find((one) => one.type === "character")?.templateId).toBe("t1");
    expect(choices.find((one) => one.type === "place")?.templateId).toBeUndefined();
  });

  it("suma las plantillas propias sin repetir las que ya son un tipo", () => {
    const choices = cardChoices(templates);
    expect(choices).toHaveLength(CARD_TYPE_IDS.length + 1);
    expect(choices.at(-1)).toMatchObject({ name: "Taberna", type: null, templateId: "t2" });
  });

  it("busca sin acentos", () => {
    expect(cardChoices(templates, "mecanica").map((one) => one.type)).toEqual(["mechanic"]);
    expect(cardChoices(templates, "zzz")).toEqual([]);
  });
});
