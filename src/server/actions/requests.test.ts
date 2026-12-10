import { beforeEach, describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { createKnowledgeRequestFromEvent } from "./requests";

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
