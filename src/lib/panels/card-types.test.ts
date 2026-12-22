import { describe, expect, it } from "vitest";
import { TEMPLATE_KINDS } from "@/lib/templates/kinds";
import { CARD_TYPE_IDS, cardChoices, type TemplateRef } from "./card-types";

const one = (id: string, name: string, kind: TemplateRef["kind"], isDefault = false) => ({
  id,
  name,
  icon: null,
  kind,
  isDefault,
});
const templates = [
  one("t1", "Ciudad", "place"),
  one("t2", "Pueblo", "place", true),
  one("t3", "Taberna", "other"),
];

describe("cardChoices", () => {
  it("cada tipo usa su plantilla habitual, se llame como se llame", () => {
    const choices = cardChoices(templates);
    expect(choices.find((choice) => choice.type === "place")?.templateId).toBe("t2");
    expect(choices.find((choice) => choice.type === "character")?.templateId).toBeUndefined();
  });

  it("un nombre igual al de un tipo ya no alcanza", () => {
    const choices = cardChoices([one("t4", "Lugar", "other")]);
    expect(choices.find((choice) => choice.type === "place")?.templateId).toBeUndefined();
  });

  it("sin habitual usa la primera de ese tipo", () => {
    const choices = cardChoices([one("t1", "Ciudad", "place"), one("t2", "Pueblo", "place")]);
    expect(choices.find((choice) => choice.type === "place")?.templateId).toBe("t1");
  });

  it("suma las otras plantillas sin repetir la que ya usa un tipo", () => {
    const choices = cardChoices(templates);
    expect(choices).toHaveLength(CARD_TYPE_IDS.length + 2);
    expect(choices.slice(-2).map((choice) => choice.name)).toEqual(["Ciudad", "Taberna"]);
  });

  it("busca sin acentos", () => {
    expect(cardChoices(templates, "mecanica").map((choice) => choice.type)).toEqual(["mechanic"]);
    expect(cardChoices(templates, "zzz")).toEqual([]);
  });

  it("todo tipo del menú es un tipo de plantilla", () => {
    expect(TEMPLATE_KINDS).toEqual(expect.arrayContaining(CARD_TYPE_IDS));
  });
});
