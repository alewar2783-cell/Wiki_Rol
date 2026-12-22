import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { FolderContentsView, type FolderItem, type FolderView } from "./folder-contents";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/" }));

const item: FolderItem = {
  id: "1",
  title: "Puerto Niebla",
  href: "/w/x/p/1",
  kind: "folder",
  icon: null,
  image: null,
  inside: 2,
  visibility: "gm",
  updatedAt: "2026-12-20T10:00:00Z",
  unknown: false,
};
const draw = (view: FolderView, asGm: boolean, items = [item]) =>
  renderToStaticMarkup(
    <FolderContentsView
      worldSlug="x"
      title="Contenido de esta carpeta"
      items={items}
      asGm={asGm}
      view={view}
      onView={() => {}}
    />,
  );

test("galería y tabla muestran lo mismo; quién la ve y cuándo cambió, solo al GM", () => {
  expect(draw("gallery", true)).toContain("2 páginas");
  expect(draw("gallery", true)).not.toContain("<table");
  expect(draw("table", true)).toContain("Quién la ve");
  const player = draw("table", false, [{ ...item, visibility: null, updatedAt: null }]);
  expect(player).toContain("Puerto Niebla");
  expect(player).not.toContain("Quién la ve");
  expect(player).not.toContain("Oculta");
});

test("vacía: el mismo aviso para todos y sin elegir vista", () => {
  expect(draw("table", true, [])).toBe(draw("table", false, []));
  expect(draw("table", false, [])).not.toContain("aria-pressed");
});
