import { describe, expect, it } from "vitest";
import type { SheetField, SheetView } from "@/lib/sheets/variables";
import {
  byPlaythrough,
  folderPeople,
  npcFolder,
  type Person,
  searchPeople,
  sheetClass,
  type SheetEntry,
  sheetLife,
} from "./people";

const person = (name: string): Person => ({
  id: name,
  name,
  href: `/w/x/fichas/${name}`,
  note: "",
  image: null,
  life: null,
  hidden: false,
});

const field = (over: Partial<SheetField>): SheetField => ({
  id: "f",
  moduleId: "m",
  key: "vida",
  label: "Vida",
  kind: "resource",
  config: {},
  value: {},
  formula: null,
  origin: "template",
  isHidden: false,
  position: "a0",
  ...over,
});

const sheet = (fields: SheetField[]): SheetView => ({
  id: "s",
  worldId: "w",
  kind: "character",
  participationId: null,
  mini: null,
  playthroughId: "p",
  pageId: "g",
  templateId: null,
  appliedVersion: 1,
  viewer: "gm",
  character: { name: "Nube", playerName: null, portraitAssetId: null },
  modules: [],
  fields,
});

const entry = (name: string, id: string, table: string): SheetEntry => ({
  sheet: sheet([]),
  playthroughId: id,
  playthroughName: table,
  person: person(name),
});

describe("lo que muestra la tarjeta de una ficha", () => {
  it("la vida, si está cargada", () => {
    expect(sheetLife(sheet([field({ value: { current: 12, max: 20 } })]))).toEqual({
      label: "Vida",
      current: 12,
      max: 20,
    });
  });

  it("sin máximo, o con otro recurso, no hay barra", () => {
    expect(sheetLife(sheet([field({ value: { current: 12 } })]))).toBeNull();
    expect(sheetLife(sheet([field({ key: "mana", value: { current: 1, max: 2 } })]))).toBeNull();
    expect(sheetLife(sheet([]))).toBeNull();
  });

  it("la clase solo si llegó", () => {
    expect(
      sheetClass(sheet([field({ key: "clase", kind: "text", value: { text: " Maga " } })])),
    ).toBe("Maga");
    expect(sheetClass(sheet([]))).toBe("");
  });
});

describe("los grupos", () => {
  const groups = byPlaythrough(
    [entry("Ana", "1", "Brisa"), entry("Beto", "2", "Ámbar"), entry("Caro", "3", "Cobre")],
    "3",
    (name, current) => `${current ? "*" : ""}${name}`,
  );

  it("la partida en curso va primero y las demás por nombre", () => {
    expect(groups.map((one) => one.title)).toEqual(["*Cobre", "Ámbar", "Brisa"]);
  });

  it("buscar no mira tildes y saca los grupos vacíos", () => {
    const found = searchPeople(
      [
        ...groups,
        {
          key: "npc",
          kind: "npc",
          title: "NPC",
          people: [],
          folders: [
            { id: "a", title: "Corte", people: [person("Bárbara")] },
            { id: "b", title: "Puerto", people: [person("Dino")] },
          ],
        },
      ],
      "BA",
    );
    expect(found.map((one) => one.key)).toEqual(["npc"]);
    expect(found[0]?.folders.map((one) => one.id)).toEqual(["a"]);
  });
});

describe("los personajes de la Wiki", () => {
  type Node = { id: string; title: string; kind: string; children: Node[] };
  const node = (title: string, kind = "page", children: Node[] = []): Node => ({
    id: title,
    title,
    kind,
    children,
  });

  it("salen de la carpeta que se llama así, con sus subcarpetas aparte", () => {
    const root = npcFolder([
      node("Lugares", "folder", [node("Puerto")]),
      node("Personajes", "folder", [
        node("Suelta"),
        node("Corte", "folder", [node("Reina"), node("Guardia", "folder", [node("Capitán")])]),
        node("Vacía", "folder"),
      ]),
    ]);
    const { loose, folders } = folderPeople(root!);
    expect(loose.map((one) => one.title)).toEqual(["Suelta"]);
    expect(folders.map((one) => [one.title, one.pages.map((page) => page.title)])).toEqual([
      ["Corte", ["Reina", "Capitán"]],
    ]);
    expect(npcFolder([node("Lugares", "folder")])).toBeNull();
  });
});
