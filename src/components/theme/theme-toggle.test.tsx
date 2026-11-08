import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { ThemeToggle } from "./theme-toggle";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/server/actions/theme", () => ({ setUseWorldThemes: vi.fn() }));

describe("ThemeToggle", () => {
  test("con el tema del mundo puesto lo dice y queda apretado", () => {
    const html = renderToStaticMarkup(<ThemeToggle enabled />);
    expect(html).toContain(es.theme.toggle.on);
    expect(html).toContain('aria-pressed="true"');
  });

  test("con el aspecto estándar lo dice y no queda apretado", () => {
    const html = renderToStaticMarkup(<ThemeToggle enabled={false} />);
    expect(html).toContain(es.theme.toggle.off);
    expect(html).toContain('aria-pressed="false"');
  });
});
