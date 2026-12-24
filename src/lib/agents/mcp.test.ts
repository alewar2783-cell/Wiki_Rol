import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { esAgentTools as t } from "@/i18n/agent-tools";
import { AgentRefusal, answerMcp, type AskDatabase } from "./mcp";
import { agentTools } from "./tools";

const ID = "e1d00000-0000-4000-8000-000000000115";
const status = {
  connection: "Claude de Ana",
  world: "Mundo inventado",
  can_propose: false,
  proposes: [],
  expires_at: "2027-01-22T10:00:00+00:00",
};
const rich = (...content: object[]) => ({
  rich: { type: "doc", content: [{ type: "paragraph", content }] },
});
const text = (value: string) => ({ type: "text", text: value });

/** Una base de mentira: contesta el estado, o `data` a la herramienta. */
const database = (data: unknown = null) =>
  vi.fn<AskDatabase>(async (rpc) => (rpc === "ai_connection_status" ? status : data));
const ask = (method: string, params?: object, db: AskDatabase = database()) =>
  answerMcp({ jsonrpc: "2.0", id: 1, method, params }, db);
async function call(name: string, args: object, data: unknown) {
  const db = database(data);
  const answer = (await ask("tools/call", { name, arguments: args }, db)) as {
    result: { content: { text: string }[]; isError?: boolean };
  };
  return { text: answer.result.content[0]!.text, isError: answer.result.isError, db };
}

describe("answerMcp", () => {
  it("se presenta con la versión pedida, o con la más nueva que conoce", async () => {
    expect(await ask("initialize", { protocolVersion: "2025-06-18" })).toMatchObject({
      id: 1,
      result: { protocolVersion: "2025-06-18" },
    });
    expect(await ask("initialize", { protocolVersion: "2099-01-01" })).toMatchObject({
      result: { protocolVersion: "2025-11-25" },
    });
  });
  it("solo las que proponen no son de lectura, y ninguna borra", async () => {
    const answer = (await ask("tools/list")) as {
      result: { tools: { name: string; annotations: object }[] };
    };
    expect(answer.result.tools).toHaveLength(13);
    for (const tool of answer.result.tools) {
      expect(tool.annotations, tool.name).toMatchObject(
        tool.name.startsWith("proponer_")
          ? { readOnlyHint: false, destructiveHint: false }
          : { readOnlyHint: true },
      );
    }
  });
  it("no contesta los avisos y rechaza lo desconocido", async () => {
    const db = database();
    expect(await answerMcp({ jsonrpc: "2.0", method: "notifications/initialized" }, db)).toBeNull();
    expect(await ask("server/discover")).toMatchObject({ error: { code: -32601 } });
    for (const name of ["borrar_todo", "constructor", "__proto__"]) {
      expect(await ask("tools/call", { name })).toMatchObject({ error: { code: -32602 } });
    }
    for (const bad of [null, [], "x", {}]) {
      expect(await answerMcp(bad, db)).toMatchObject({ id: null, error: { code: -32600 } });
    }
  });
  it("todo mensaje pasa por la base: con la llave cortada no contesta nada", async () => {
    const denied = async () => {
      throw new AgentRefusal("denied");
    };
    for (const message of [
      null,
      { jsonrpc: "2.0", method: "notifications/initialized" },
      ...["initialize", "ping", "tools/list", "otra"].map((method) => ({
        jsonrpc: "2.0",
        id: 1,
        method,
      })),
      ...["buscar", "leer_pagina", "no_existe"].map((name) => ({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: { texto: "x" } },
      })),
    ]) {
      await expect(answerMcp(message, denied)).rejects.toThrow("denied");
    }
  });
  it("al pasarse de un tope o fallar, se lo dice a la IA sin detalles", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const reason of ["too_fast", "conversation_limit", "failed"] as const) {
      const answer = await ask("tools/call", { name: "ver_tiradas" }, async () => {
        throw new AgentRefusal(reason);
      });
      expect(answer).toMatchObject({
        result: { isError: true, content: [{ text: t.refused[reason] }] },
      });
    }
    // Una respuesta que no se entiende no se filtra en el error
    const odd = await call("ver_misiones", {}, { items: "SECRETO" });
    expect(odd.isError).toBe(true);
    expect(odd.text).toBe(t.refused.failed);
    vi.restoreAllMocks();
  });
});

describe("herramientas", () => {
  it("un pedido por herramienta, con lo que pidió la IA", async () => {
    const { db } = await call("leer_pagina", { id: ID, desde: 3 }, null);
    expect(db.mock.calls).toEqual([["ai_read_page", { p_page_id: ID, p_from: 3 }]]);
  });
  it("lo que no se ve, lo que no existe y un id que no puede existir se contestan igual", async () => {
    expect((await call("leer_pagina", { id: ID }, null)).text).toBe(t.notFound);
    expect((await call("leer_pagina", { id: "cualquier cosa" }, null)).text).toBe(t.notFound);
  });
  it("rechaza argumentos de más o del tipo equivocado", async () => {
    for (const [name, args] of [
      ["leer_pagina", {}],
      ["leer_pagina", { id: ID, mundo: "otro" }],
      ["buscar", { texto: "" }],
      ["ver_misiones", { desde: -1 }],
      ["ver_tiradas", { p_world_id: ID }],
    ] as const) {
      const answer = await ask("tools/call", { name, arguments: args });
      expect(answer, name).toMatchObject({ error: { code: -32602 } });
    }
  });

  it("escribe una página: datos, texto, columnas, listas y lo que no se sabe", async () => {
    const block = (type: string, depth: number, content: object, extra = {}) => ({
      kind: "block",
      type,
      depth,
      content,
      ...extra,
    });
    const { text: page } = await call(
      "leer_pagina",
      { id: ID },
      {
        id: ID,
        title: "Capitana Vesna",
        unknown: false,
        secret: false,
        next: 9,
        items: [
          { kind: "property", label: "Raza", value: "Humana" },
          { kind: "property", label: "Nació", value: { day: 12, precision: "day" } },
          block("columns", 0, {}),
          block("column", 1, {}),
          block("heading_2", 2, rich(text("Apariencia"))),
          block(
            "paragraph",
            2,
            rich(text("Amiga de "), { type: "mention", attrs: { hidden: true } }),
          ),
          block("bulleted_item", 0, rich(text("Uno"))),
          block("bulleted_item", 1, rich(text("Adentro"))),
          block("panel", 0, { title: "Rumores" }, { secret: true }),
          block("paragraph", 1, rich(text("Es espía.")), { unknown: true }),
          block("counter", 0, { label: "Balas", value: 2, max: 6 }),
          { too_long: true },
        ],
      },
    );
    expect(page).toBe(
      [
        "# Capitana Vesna",
        "- Raza: Humana\n- Nació: día 12",
        "## Apariencia",
        "Amiga de ???",
        "- Uno\n  - Adentro",
        t.secret,
        "**Rumores**",
        t.unknown,
        "Es espía.",
        "**Balas** · 2/6",
        t.tooLong,
        t.more(9),
      ]
        .join("\n\n")
        .replace("Adentro\n\n", "Adentro\n"),
    );
  });

  it("escribe las tiradas con su total", async () => {
    const { text: rolls } = await call(
      "ver_tiradas",
      {},
      {
        next: null,
        items: [
          {
            at: "2026-12-23T19:04:39+00:00",
            who: "Tork",
            label: "Romper la puerta",
            expression: "1d20 + 4",
            modifiers: [],
            dice: [[15]],
          },
          {
            at: "2026-12-23T19:01:00+00:00",
            who: "Tork",
            expression: "1d20",
            modifiers: [],
            dice: [[20]],
            offline: true,
          },
        ],
      },
    );
    expect(rolls).toBe(
      "- 2026-12-23 19:04 Tork · Romper la puerta · 1d20 + 4 = **19**\n" +
        "- 2026-12-23 19:01 Tork · 1d20 = **20** · sin conexión",
    );
  });

  it("en la ficha calcula las fórmulas, pero no las muestra ni nombra lo que está oculto", async () => {
    const field = (key: string, label: string, rest: object) => ({
      id: key,
      moduleId: "m",
      key,
      label,
      kind: "number",
      config: {},
      value: {},
      formula: null,
      origin: "template",
      isHidden: false,
      position: "a0",
      ...rest,
    });
    const { text: sheet } = await call(
      "leer_mi_ficha",
      {},
      {
        id: ID,
        title: "Lyra",
        notes_page: null,
        modules: [{ id: "m", label: "Datos" }],
        locked: ["maldicion"],
        fields: [
          field("fuerza", "Fuerza", { value: { number: 4 } }),
          field("doble", "Doble", { formula: "@fuerza * 2" }),
          field("raro", "Raro", { formula: "@maldicion + 1" }),
        ],
        next: null,
        items: [
          {
            kind: "item",
            title: "Cuerda",
            quantity: 2,
            equipped: false,
            text: "De seda.",
            ref: "soga",
          },
        ],
      },
    );
    // La clave, solo en lo que se puede proponer: lo calculado no se escribe
    expect(sheet).toContain("- Fuerza: 4 {clave fuerza · number}\n- Doble: 8\n");
    expect(sheet).toContain("- **Cuerda** · ×2 · De seda. · {ref soga}");
    expect(sheet).not.toMatch(/maldicion|Raro|@/);
  });
});

describe("proponer", () => {
  it("manda a la base lo que pidió, y avisa que todavía no cambió nada", async () => {
    const sheet = await call(
      "proponer_en_mi_ficha",
      { resumen: "Sube", valores: { fuerza: { number: 12 } } },
      { id: ID, pending: 2 },
    );
    expect(sheet.db.mock.calls).toEqual([
      [
        "ai_propose_sheet",
        {
          p_summary: "Sube",
          p_data: { valores: { fuerza: { number: 12 } } },
          p_sheet_id: null,
        },
      ],
    ]);
    expect(sheet).toMatchObject({ text: t.proposed(2), isError: undefined });
    const journal = await call(
      "proponer_en_mi_diario",
      { resumen: "Corrijo", capitulo: ID, cambios: [{ parrafo: "a1", texto: "" }] },
      { id: ID, pending: 1 },
    );
    expect(journal.db.mock.calls[0]![1]).toMatchObject({
      p_page_id: ID,
      p_changes: [{ parrafo: "a1", texto: "" }],
    });
  });
  it("en la wiki: una página nueva o cambios en una que ya está, y nunca quién la ve", async () => {
    const nueva = await call(
      "proponer_en_la_wiki",
      { resumen: "Una taberna", titulo: "La taberna", texto: "## Sala", adentro_de: ID },
      { id: ID, pending: 1 },
    );
    expect(nueva.db.mock.calls).toEqual([
      [
        "ai_propose_wiki",
        {
          p_summary: "Una taberna",
          p_text: "## Sala",
          p_page_id: null,
          p_title: "La taberna",
          p_changes: [],
          p_parent_id: ID,
        },
      ],
    ]);
    const mostrar = { resumen: "x", pagina: ID, texto: "y", visibilidad: "all" };
    expect(
      await ask("tools/call", { name: "proponer_en_la_wiki", arguments: mostrar }),
    ).toMatchObject({ error: { code: -32602 } });
  });
  it("si la base no la guardó, le dice qué corregir", async () => {
    const answer = await call(
      "proponer_en_mi_ficha",
      { resumen: "x" },
      { error: "lines", lines: [{ name: "iniciativa", reason: "calculado" }] },
    );
    expect(answer.isError).toBe(true);
    expect(answer.text).toBe(`${t.proposalErrors.lines}\n- iniciativa: ${t.lineReasons.calculado}`);
  });
  it("rechaza lo que no se puede proponer y dice dónde está", async () => {
    const answer = await ask("tools/call", {
      name: "proponer_en_mi_ficha",
      arguments: { resumen: "x", objetos: [{ ref: "a", nombre: "A", dueño: "otro" }] },
    });
    expect(answer).toMatchObject({
      error: { code: -32602, message: "Invalid arguments: objetos.0" },
    });
  });
  it("un párrafo del diario propio dice cómo nombrarlo", async () => {
    const { text: page } = await call(
      "leer_pagina",
      { id: ID },
      {
        id: ID,
        title: "Día 1",
        next: null,
        items: [
          { kind: "block", type: "paragraph", depth: 0, content: rich(text("Hola")), ref: "a1" },
        ],
      },
    );
    expect(page).toContain("Hola {párrafo a1}");
  });
});

it("el archivo de instrucciones nombra todas las herramientas, y ninguna que no exista", () => {
  const guide = readFileSync("public/instrucciones-ia.md", "utf8");
  const named = [...guide.matchAll(/^\| `(\w+)`/gm)].map((match) => match[1]);
  expect(named.sort()).toEqual(Object.keys(agentTools).sort());
});
