import { afterEach, describe, expect, it, vi } from "vitest";
import { agentTools, inputSchema } from "@/lib/agents/tools";
import { plainSchema, preferred, ProviderError, providers, type ProviderId } from "./providers";

const KEY = "clave-inventada";
const answers = (...list: { status?: number; body: unknown }[]) => {
  const mock = vi.fn<typeof fetch>();
  for (const { status = 200, body } of list) {
    mock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
  }
  vi.stubGlobal("fetch", mock);
  return mock;
};
const ask = (id: ProviderId, extra = {}) =>
  providers[id].ask({
    key: KEY,
    model: "un-modelo",
    system: "Reglas",
    turns: [providers[id].user("Hola")],
    tools: [{ name: "buscar", description: "Busca", inputSchema: { type: "object" } }],
    final: false,
    ...extra,
  });
const sent = (mock: ReturnType<typeof answers>) => {
  const [url, init] = mock.mock.calls[0]!;
  return { url: String(url), init: init!, body: JSON.parse(String(init!.body)) };
};
afterEach(() => vi.unstubAllGlobals());

const REPLIES: Record<ProviderId, { call: unknown; text: unknown }> = {
  gemini: {
    call: {
      candidates: [
        {
          content: {
            role: "model",
            parts: [
              {
                functionCall: { id: "1", name: "buscar", args: { texto: "faro" } },
                thoughtSignature: "firma",
              },
            ],
          },
        },
      ],
    },
    text: {
      candidates: [{ content: { parts: [{ text: "pienso", thought: true }, { text: "Listo" }] } }],
    },
  },
  openai: {
    call: {
      choices: [
        {
          message: {
            role: "assistant",
            content: null,
            tool_calls: [
              {
                id: "1",
                type: "function",
                function: { name: "buscar", arguments: '{"texto":"faro"}' },
              },
            ],
          },
        },
      ],
    },
    text: { choices: [{ message: { role: "assistant", content: "Listo" } }] },
  },
  openrouter: { call: null, text: { choices: [{ message: { content: "Listo" } }] } },
  anthropic: {
    call: {
      stop_reason: "tool_use",
      content: [
        { type: "thinking", thinking: "", signature: "firma" },
        { type: "tool_use", id: "1", name: "buscar", input: { texto: "faro" } },
      ],
    },
    text: { stop_reason: "end_turn", content: [{ type: "text", text: "Listo" }] },
  },
};

describe("cada IA", () => {
  for (const id of ["gemini", "openai", "openrouter", "anthropic"] as const) {
    it(`${id}: manda la clave en una cabecera y nunca en la dirección ni en el cuerpo`, async () => {
      const mock = answers({ body: REPLIES[id].text });
      expect((await ask(id)).text).toBe("Listo");
      const { url, init, body } = sent(mock);
      expect(url).toMatch(/^https:/);
      expect(url).not.toContain(KEY);
      expect(JSON.stringify(body)).not.toContain(KEY);
      expect(JSON.stringify(init.headers)).toContain(KEY);
      expect(init.credentials).toBe("omit");
    });
  }

  for (const id of ["gemini", "openai", "anthropic"] as const) {
    it(`${id}: entiende un pedido a la wiki y devuelve el turno sin tocarlo`, async () => {
      answers({ body: REPLIES[id].call });
      const step = await ask(id);
      expect(step.calls).toEqual([{ id: "1", name: "buscar", args: { texto: "faro" } }]);
      if (id !== "openai") expect(JSON.stringify(step.raw)).toContain("firma");
      const back = providers[id].results([
        { call: step.calls[0]!, text: "El faro", isError: false },
      ]);
      expect(JSON.stringify(back)).toContain("El faro");
    });
  }

  it("dice qué pasó con cada error", async () => {
    const reason = async (status: number, body: unknown) => {
      answers({ status, body });
      return ask("gemini").catch((error: ProviderError) => error.reason);
    };
    expect(await reason(400, { error: { details: [{ reason: "API_KEY_INVALID" }] } })).toBe(
      "bad_key",
    );
    expect(await reason(429, {})).toBe("quota");
    expect(await reason(404, {})).toBe("no_model");
    expect(await reason(400, {})).toBe("failed");
    answers({ body: { candidates: [], promptFeedback: { blockReason: "SAFETY" } } });
    await expect(ask("gemini")).rejects.toMatchObject({ reason: "blocked" });
  });

  it("si está saturada prueba una vez más", async () => {
    vi.useFakeTimers();
    const mock = answers({ status: 503, body: {} }, { body: REPLIES.gemini.text });
    const answer = ask("gemini");
    await vi.advanceTimersByTimeAsync(2_000);
    expect((await answer).text).toBe("Listo");
    expect(mock).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("los modelos: solo los que sirven para charlar, con el recomendado primero", async () => {
    const one = (name: string, method = "generateContent") => ({
      name: `models/${name}`,
      supportedGenerationMethods: [method],
    });
    answers({
      body: {
        models: [
          one("gemini-9-pro"),
          one("gemini-9-flash-image"),
          one("gemini-flash-latest"),
          one("gemini-embedding-1", "embedContent"),
          one("otra-cosa"),
        ],
      },
    });
    expect(await providers.gemini.models(KEY)).toEqual(["gemini-flash-latest", "gemini-9-pro"]);
    expect(preferred(["a", "b"], [/zzz/])).toEqual(["b", "a"]);
  });
});

it("los esquemas de la wiki quedan solo con lo que entienden todas las IA", () => {
  const known = new Set([
    "type",
    "description",
    "enum",
    "required",
    "properties",
    "items",
    "anyOf",
    "additionalProperties",
  ]);
  const visit = (schema: Record<string, unknown>) => {
    for (const key of Object.keys(schema)) expect(known).toContain(key);
    for (const one of Object.values((schema.properties ?? {}) as object)) visit(one);
    if (schema.additionalProperties) visit(schema.additionalProperties as Record<string, unknown>);
    if (schema.items) visit(schema.items as Record<string, unknown>);
    for (const one of (schema.anyOf ?? []) as Record<string, unknown>[]) visit(one);
  };
  for (const tool of Object.values(agentTools)) {
    const original = inputSchema(tool);
    // plainSchema no sigue referencias: si algún día aparecen, hay que resolverlas
    expect(JSON.stringify(original)).not.toContain("$ref");
    const plain = plainSchema(original);
    expect(plain.type).toBe("object");
    visit(plain);
  }
});
