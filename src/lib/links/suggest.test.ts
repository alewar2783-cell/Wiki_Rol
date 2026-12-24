import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { type LinkTarget, locate, suggestLinks } from "./suggest";

const doc = (...content: JSONContent[]): JSONContent => ({
  type: "doc",
  content: [{ type: "paragraph", content }],
});
const text = (value: string, mark?: string): JSONContent => ({
  type: "text",
  text: value,
  ...(mark ? { marks: [{ type: mark }] } : {}),
});
const mention = (id: string): JSONContent => ({ type: "mention", attrs: { page_id: id } });
const target = (id: string, title: string, aliases: string[] = []): LinkTarget => ({
  id,
  title,
  icon: null,
  aliases,
  folder: null,
  restricted: false,
});
const ask = (content: JSONContent[], targets: LinkTarget[], self = "yo") =>
  suggestLinks([{ id: "b", doc: doc(...content) }], targets, self).map((one) => [
    one.text,
    ...one.targets.map(({ id }) => id),
  ]);

describe("suggestLinks", () => {
  it("encuentra títulos sin mirar tildes ni mayúsculas, y también sin su artículo", () => {
    const targets = [target("r", "El Reino Principal"), target("m", "Mímico")];
    expect(ask([text("Salimos del reino principal y vimos un MIMICO.")], targets)).toEqual([
      ["reino principal", "r"],
      ["MIMICO", "m"],
    ]);
  });

  it("palabras enteras, y entre dos nombres gana el más largo", () => {
    const targets = [target("p", "Puerto"), target("n", "Puerto Niebla"), target("a", "Ana")];
    expect(ask([text("Puerto Niebla y la Anaconda")], targets)).toEqual([["Puerto Niebla", "n"]]);
  });

  it("un alias que empieza antes no le gana al nombre completo", () => {
    const targets = [target("v", "Capitana Vesna", ["La Capitana"]), target("p", "Puerto Niebla")];
    expect(ask([text("Hoy la Capitana Vesna nos llevó a Puerto Niebla")], targets)).toEqual([
      ["Capitana Vesna", "v"],
      ["Puerto Niebla", "p"],
    ]);
  });

  it("cada tarjeta una vez; ni la propia página ni las ya enlazadas", () => {
    const targets = [target("a", "Aldric"), target("b", "Brisa"), target("yo", "Diario")];
    expect(ask([mention("b"), text(" Aldric, Aldric, Brisa y Diario")], targets)).toEqual([
      ["Aldric", "a"],
    ]);
  });

  it("no toca enlaces ni código, pero sí un nombre con una parte en negrita", () => {
    const targets = [target("n", "Puerto Niebla"), target("a", "Aldric")];
    expect(
      ask([text("Puerto ", "bold"), text("Niebla "), text("Aldric", "link")], targets),
    ).toEqual([["Puerto Niebla", "n"]]);
  });

  it("dos tarjetas con el mismo nombre se ofrecen juntas; los alias también valen", () => {
    const targets = [
      target("1", "Torre Alta"),
      target("2", "Torre alta"),
      target("3", "Rey", ["Osric"]),
    ];
    expect(ask([text("La Torre Alta de Osric")], targets)).toEqual([
      ["Torre Alta", "1", "2"],
      ["Osric", "3"],
    ]);
  });

  it("lo que puede ser una palabra común va al final", () => {
    const targets = [target("s", "Sombra"), target("a", "Aldric")];
    expect(ask([text("una sombra siguió a Aldric")], targets).map(([word]) => word)).toEqual([
      "Aldric",
      "sombra",
    ]);
  });
});

describe("locate", () => {
  it("da las posiciones del editor, contando una por cada mención", () => {
    expect(locate(doc(mention("x"), text(" ve a Aldric")), "Aldric")).toEqual({ from: 8, to: 14 });
    expect(locate(doc(text("Aldricson")), "Aldric")).toBeNull();
  });
});
