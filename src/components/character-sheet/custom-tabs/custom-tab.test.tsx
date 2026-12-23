import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import type { CustomTab } from "@/lib/sheets/custom-tabs";
import { CustomTabView } from "./custom-tab";
import type { CustomTabsApi } from "./use-custom-tabs";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/server/actions/sheet-prefs", () => ({}));

const tab: CustomTab = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Aliados",
  blocks: [
    { id: "a", type: "page", title: "", pageId: "33333333-3333-4333-8333-333333333333" },
    { id: "b", type: "page", title: "", pageId: "44444444-4444-4444-8444-444444444444" },
    { id: "c", type: "text", title: "Notas", text: "Ver [[Posada]]" },
  ],
};

const render = (canEdit: boolean) =>
  renderToStaticMarkup(
    <CustomTabView
      tab={tab}
      canEdit={canEdit}
      custom={{ creating: [] } as unknown as CustomTabsApi}
      pages={{ "33333333-3333-4333-8333-333333333333": <p>Mi página</p> }}
      renderBlock={() => null}
      options={{ categories: [], itemTypes: [], modules: [] }}
      onRemoved={() => {}}
    />,
  );

describe("CustomTabView", () => {
  it("se lee limpia: sin campos, y una página que no está se ofrece escribir", () => {
    const html = render(true);
    expect(html).toContain("Mi página");
    expect(html).toContain(es.sheets.customTabs.writePage);
    expect(html).toContain(es.sheets.customTabs.edit);
    expect(html).not.toContain("<textarea");
    expect(html).not.toContain("<select");
    expect(html).not.toContain("[[");
  });

  it("quien no puede editar no ve botones", () => {
    const html = render(false);
    expect(html).not.toContain("<button");
  });
});
