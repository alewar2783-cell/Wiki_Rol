import { describe, expect, it } from "vitest";
import { parseGraphData } from "./data";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";

const raw = {
  nodes: [
    { id: ID_A, title: "Eldoria", icon: "🗡️", kind: "page", collection_id: ID_C, degree: 2 },
    { id: ID_B, title: "Lugares", icon: null, kind: "folder", collection_id: null, degree: 0 },
  ],
  edges: [
    {
      id: "e1",
      kind: "relation",
      source: ID_A,
      target: ID_B,
      label: "vive en",
      color: null,
      directed: true,
    },
  ],
  collections: [{ id: ID_C, name: "Reinos", count: 1 }],
  truncated: false,
  trimmed: true,
  total_nodes: 2,
};

describe("parseGraphData", () => {
  it("acepta la forma de la RPC y pasa a camelCase", () => {
    const data = parseGraphData(raw);
    expect(data).not.toBeNull();
    expect(data?.nodes[0]).toEqual({
      id: ID_A,
      title: "Eldoria",
      icon: "🗡️",
      kind: "page",
      collectionId: ID_C,
      degree: 2,
    });
    expect(data?.nodes[1]?.collectionId).toBeNull();
    expect(data?.edges[0]).toEqual({
      id: "e1",
      kind: "relation",
      source: ID_A,
      target: ID_B,
      label: "vive en",
      color: null,
      directed: true,
      manage: null,
    });
    expect(data?.collections).toEqual([{ id: ID_C, name: "Reinos", count: 1 }]);
    expect(data?.totalNodes).toBe(2);
    expect(data?.trimmed).toBe(true);
    expect(data?.truncated).toBe(false);
  });

  it("devuelve null para lo que no tiene la forma de la RPC", () => {
    expect(parseGraphData(null)).toBeNull();
    expect(parseGraphData("x")).toBeNull();
    expect(parseGraphData({ edges: [], collections: [] })).toBeNull();
  });

  it("sin positions (jugadores o centro oculto) da {}", () => {
    expect(parseGraphData(raw)?.positions).toEqual({});
  });

  it("parsea positions a un mapa por id y descarta las no numericas", () => {
    const data = parseGraphData({
      ...raw,
      positions: [
        { id: ID_A, x: 10.5, y: -3 },
        { id: ID_B, x: "1", y: 2 },
        { id: ID_C, x: null, y: 2 },
        { id: "z", x: 1e999, y: 2 },
      ],
    });
    expect(data?.positions).toEqual({ [ID_A]: { x: 10.5, y: -3 } });
  });

  it("parsea una conexion manual con manage (GM)", () => {
    const manual = {
      id: "m7",
      kind: "manual",
      source: ID_A,
      target: ID_B,
      label: "rival",
      color: "red",
      directed: false,
      manage: { linkId: 7, visibility: "custom", visibleTo: [ID_C] },
    };
    const data = parseGraphData({ ...raw, edges: [manual] });
    expect(data?.edges[0]).toEqual({
      ...manual,
      manage: { linkId: 7, visibility: "custom", visibleTo: [ID_C] },
    });
  });

  it("una conexion manual de jugador no trae manage", () => {
    const data = parseGraphData({
      ...raw,
      edges: [
        {
          id: "m1",
          kind: "manual",
          source: ID_A,
          target: ID_B,
          label: null,
          color: "gold",
          directed: true,
        },
      ],
    });
    expect(data?.edges[0]?.manage).toBeNull();
    expect(data?.edges[0]?.color).toBe("gold");
  });

  it("un color desconocido en una manual pasa a gray; en otras a null", () => {
    const data = parseGraphData({
      ...raw,
      edges: [
        {
          id: "m1",
          kind: "manual",
          source: ID_A,
          target: ID_B,
          label: null,
          color: "fucsia",
          directed: false,
        },
        {
          id: "e2",
          kind: "mention",
          source: ID_A,
          target: ID_B,
          label: null,
          color: "red",
          directed: false,
        },
      ],
    });
    expect(data?.edges[0]?.color).toBe("gray");
    expect(data?.edges[1]?.color).toBeNull();
  });
});
