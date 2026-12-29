import { beforeEach, expect, it, vi } from "vitest";
import { readLink, type WikiLink } from "@/lib/assistant/storage";
import { useAssistantStore } from "./assistant";

vi.mock("@/server/actions/assistant", () => ({ disconnectAssistant: vi.fn() }));

const link: WikiLink = {
  connectionId: "c",
  clientId: "cliente",
  accessToken: "a",
  refreshToken: "r",
  canPropose: true,
};

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  });
});

it("un permiso que llega tarde queda en su mundo, no en el que se abrió después", () => {
  const store = useAssistantStore.getState();
  store.load("ana", "uno");
  store.load("ana", "dos");
  store.saveLink("ana", "uno", link);
  expect(readLink("ana", "uno")).toEqual(link);
  expect(readLink("ana", "dos")).toBeNull();
  expect(useAssistantStore.getState().link).toBeNull();
});
