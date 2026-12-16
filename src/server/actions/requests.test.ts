import { beforeEach, describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { createKnowledgeRequestFromEvent, requestFromQuest } from "./requests";

const rpc = vi.fn();
const revalidate = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidate(...args) }));
vi.mock("@/server/supabase", () => ({
  createSupabaseServerClient: async () => ({ rpc }),
}));

const eventId = "b3000000-0000-4000-8000-000000000001";
const input = { worldSlug: "mundo", eventId, message: "  Lo vi  ", evidence: [] };

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ error: null });
  revalidate.mockReset();
});

describe("createKnowledgeRequestFromEvent", () => {
  it("manda solo el id del evento, el motivo y las pruebas", async () => {
    expect(await createKnowledgeRequestFromEvent(input)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("request_from_event", {
      p_event_id: eventId,
      p_message: "Lo vi",
      p_evidence_page_ids: [],
    });
    expect(revalidate).toHaveBeenCalledWith("/w/mundo/solicitudes");
  });

  it("sin motivo no llega a la base", async () => {
    expect(await createKnowledgeRequestFromEvent({ ...input, message: " " })).toEqual({
      ok: false,
      error: es.requests.errors.reason,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("traduce los errores de la base", async () => {
    rpc.mockResolvedValue({ error: { code: "P0002", message: "event not found" } });
    expect(await createKnowledgeRequestFromEvent(input)).toEqual({
      ok: false,
      error: es.requests.errors.notFound,
    });
    rpc.mockResolvedValue({ error: { code: "P0001", message: "too_many" } });
    expect(await createKnowledgeRequestFromEvent(input)).toEqual({
      ok: false,
      error: es.requests.errors.tooMany,
    });
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("requestFromQuest", () => {
  const questInput = {
    worldSlug: "mundo",
    playthroughId: "b3000000-0000-4000-8000-000000000002",
    questId: "b3000000-0000-4000-8000-000000000003",
    message: "  Lo vi  ",
    evidence: [],
  };

  it("manda la partida, la misión, el motivo y las pruebas", async () => {
    expect(await requestFromQuest(questInput)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("request_from_quest", {
      p_playthrough_id: questInput.playthroughId,
      p_quest_id: questInput.questId,
      p_message: "Lo vi",
      p_evidence_page_ids: [],
    });
    expect(revalidate).toHaveBeenCalledWith("/w/mundo/solicitudes");
  });

  it("sin motivo o con ids mal no llega a la base", async () => {
    expect(await requestFromQuest({ ...questInput, message: " " })).toEqual({
      ok: false,
      error: es.requests.errors.reason,
    });
    expect(await requestFromQuest({ ...questInput, questId: "x" })).toEqual({
      ok: false,
      error: es.requests.errors.generic,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("acepta ids que no son v4 (los de los datos de ejemplo)", async () => {
    const seed = "a0000000-0000-0000-0000-000000000001";
    expect(await requestFromQuest({ ...questInput, questId: seed, playthroughId: seed })).toEqual({
      ok: true,
    });
    expect(rpc).toHaveBeenCalled();
  });

  it("una misión oculta o de otra partida responde como si no existiera", async () => {
    rpc.mockResolvedValue({ error: { code: "P0002", message: "quest not found" } });
    expect(await requestFromQuest(questInput)).toEqual({
      ok: false,
      error: es.requests.errors.notFound,
    });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("el GM no pide", async () => {
    rpc.mockResolvedValue({ error: { code: "42501", message: "x" } });
    expect(await requestFromQuest(questInput)).toEqual({
      ok: false,
      error: es.requests.errors.onlyPlayers,
    });
  });
});
