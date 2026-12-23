import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Notebook, type NotebookEntry } from "./notebook";

vi.mock("@/components/panels/panel-context", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  usePathname: () => "/w/mundo/p/diario",
}));
vi.mock("@/server/actions/journals", () => ({
  createJournalChapter: vi.fn(),
  createJournalDay: vi.fn(),
  moveJournalDay: vi.fn(),
}));

const entry = (over: Partial<NotebookEntry>): NotebookEntry => ({
  id: "s1",
  title: "Sección",
  meta: "3 de enero de 2026",
  searchText: "",
  session: null,
  tags: [],
  dateLabel: "3 de enero de 2026",
  isNote: false,
  isChapter: false,
  isDay: false,
  days: [],
  rest: null,
  restText: "",
  body: <p>cuerpo</p>,
  readBody: <p>cuerpo</p>,
  ...over,
});

const chapter = entry({
  id: "c1",
  title: "Capítulo 1",
  isChapter: true,
  days: [
    { dayKey: "a", title: "Día 2", number: 2, searchText: "", body: <p>texto del dos</p> },
    { dayKey: "b", title: "Día 1", number: 1, searchText: "", body: <p>texto del uno</p> },
  ],
});

describe("Notebook", () => {
  it("con capítulos abre por capítulo, y lo plegado no se dibuja", () => {
    const html = renderToStaticMarkup(<Notebook entries={[chapter]} initialOpenId={null} />);
    expect(html).toContain("Capítulo 1");
    expect(html).toContain("2 días");
    expect(html).not.toContain("texto del");
  });
  it("despliega el día pedido y los ordena por número", () => {
    const html = renderToStaticMarkup(
      <Notebook entries={[chapter]} initialOpenId={null} initialDay="c1:a" />,
    );
    expect(html.indexOf("Día 1")).toBeLessThan(html.indexOf("Día 2"));
    expect(html).toContain("texto del dos");
    expect(html).not.toContain("texto del uno");
  });
  it("sin capítulos muestra las secciones, y solo dibuja la abierta", () => {
    const html = renderToStaticMarkup(
      <Notebook
        entries={[
          entry({ id: "x", title: "Una", body: <p>abierta</p> }),
          entry({ id: "y", title: "Otra", body: <p>cerrada</p> }),
        ]}
        initialOpenId="x"
      />,
    );
    expect(html).toContain("abierta");
    expect(html).not.toContain("cerrada");
  });
  it("solo su autor puede escribir y mover", () => {
    const writer = {
      worldSlug: "mundo",
      folderId: "f",
      editingId: null,
      sections: [{ id: "c1", title: "Capítulo 1", isChapter: true, readers: [] }],
      nextDay: 3,
    };
    const props = { entries: [chapter], initialOpenId: null, initialDay: "c1:a" };
    expect(renderToStaticMarkup(<Notebook {...props} />)).not.toContain("Mover a un capítulo");
    const mine = renderToStaticMarkup(<Notebook {...props} writer={writer} />);
    expect(mine).toContain("Mover a un capítulo");
    expect(mine).toContain("Nuevo día");
  });
});
