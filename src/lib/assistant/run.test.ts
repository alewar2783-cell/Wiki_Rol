import { afterEach, describe, expect, it, vi } from "vitest";
import { ProviderError, providers, type Step } from "./providers";
import { answerQuestion, MAX_ROUNDS } from "./run";
import type { ChatMessage } from "./storage";

const setup = { provider: "gemini" as const, key: "k", model: "m", models: [] };
const start = { instructions: "Reglas de la wiki", tools: [] };
const call = (name: string): Step => ({
  text: "",
  calls: [{ id: "1", name, args: {} }],
  raw: { role: "model" },
});
const say = (text: string): Step => ({ text, calls: [], raw: {} });
const messages: ChatMessage[] = [{ role: "user", text: "¿Qué es el faro?" }];
const wiki = (text = "El faro", isError = false) => ({
  use: vi.fn(async () => ({ text, isError })),
});
afterEach(() => vi.restoreAllMocks());

describe("una pregunta", () => {
  it("lee la wiki, le pasa lo leído a la IA y contesta", async () => {
    const ask = vi.spyOn(providers.gemini, "ask");
    ask.mockResolvedValueOnce(call("buscar")).mockResolvedValueOnce(say("Es una torre."));
    const answer = await answerQuestion({
      setup,
      wiki: wiki(),
      start,
      messages,
      place: { title: "El Faro", id: "abc" },
    });
    expect(answer).toEqual({ text: "Es una torre.", proposed: false });
    const input = ask.mock.calls[1]![0];
    expect(input.system).toContain("Reglas de la wiki");
    expect(input.system).toContain("«El Faro» (id abc)");
    expect(JSON.stringify(input.turns)).toContain('"result":"El faro"');
  });

  it("avisa que hay una propuesta solo si la wiki la guardó", async () => {
    for (const isError of [false, true]) {
      const ask = vi.spyOn(providers.gemini, "ask");
      ask.mockResolvedValueOnce(call("proponer_en_mi_ficha")).mockResolvedValueOnce(say("Hecho"));
      const answer = await answerQuestion({
        setup,
        wiki: wiki("x", isError),
        start,
        messages,
        place: null,
      });
      expect(answer.proposed).toBe(!isError);
    }
  });

  it("si la IA falla después de proponer, la propuesta no se pierde ni se repite", async () => {
    const ask = vi.spyOn(providers.gemini, "ask");
    ask
      .mockResolvedValueOnce(call("proponer_en_mi_ficha"))
      .mockRejectedValueOnce(new ProviderError("busy"));
    const answer = await answerQuestion({ setup, wiki: wiki(), start, messages, place: null });
    expect(answer.proposed).toBe(true);
    expect(answer.text).toContain("propuesto");
  });

  it("no da vueltas para siempre: la última tiene que contestar", async () => {
    const ask = vi.spyOn(providers.gemini, "ask").mockResolvedValue(call("buscar"));
    const { use } = wiki();
    const answer = await answerQuestion({ setup, wiki: { use }, start, messages, place: null });
    expect(use).toHaveBeenCalledTimes(MAX_ROUNDS);
    expect(ask.mock.calls.at(-1)![0].final).toBe(true);
    expect(answer.text).toContain("No llegué");
  });

  it("recorta lo larguísimo y la charla vieja, que empieza siempre por la persona", async () => {
    const ask = vi.spyOn(providers.gemini, "ask");
    ask.mockResolvedValueOnce(call("leer_pagina")).mockResolvedValueOnce(say("Listo"));
    const long: ChatMessage[] = Array.from({ length: 41 }, (_, i) => ({
      role: i % 2 ? "assistant" : "user",
      text: `mensaje ${i}`,
    }));
    await answerQuestion({
      setup,
      wiki: wiki("x".repeat(90_000)),
      start,
      messages: long,
      place: null,
    });
    const { turns } = ask.mock.calls[1]![0];
    expect(turns[0]!.role).toBe("user");
    expect(JSON.stringify(turns).length).toBeLessThan(40_000);
  });
});
