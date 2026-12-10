import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/search", () => ({ searchWorld: vi.fn() }));

import { withoutPage } from "./page-search";

describe("withoutPage", () => {
  const pages = [
    { id: "a", title: "A" },
    { id: "b", title: "B" },
  ];
  it("quita la página excluida", () => {
    expect(withoutPage(pages, "a")).toEqual([{ id: "b", title: "B" }]);
  });
  it("sin exclusión deja todo", () => {
    expect(withoutPage(pages)).toEqual(pages);
  });
});
