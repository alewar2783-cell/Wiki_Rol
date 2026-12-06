import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { es } from "@/i18n/es";
import { EXAMPLE_ABILITIES } from "@/lib/combat/examples";
import { CombatForm } from "./combat-form";

const render = (value: unknown, canEdit = true) =>
  renderToStaticMarkup(<CombatForm value={value} canEdit={canEdit} onSave={vi.fn()} />);

const t = es.abilities.combatForm;
const disparo = EXAMPLE_ABILITIES[1]?.combat;

describe("CombatForm", () => {
  test("sin permiso no tiene controles editables", () => {
    for (const value of [null, disparo]) {
      const html = render(value, false);
      expect(html).not.toMatch(/<(input|select|textarea|button|details)/);
    }
    expect(render(disparo, false)).toContain(t.readOnlyOn);
    expect(render(null, false)).toBe("");
  });

  test("con permiso va plegado, apagado de entrada y con su botón de guardar", () => {
    const html = render(null);
    expect(html).toContain("<details");
    expect(html).not.toContain("<details open");
    expect(html).toContain(t.title);
    expect(html).toContain(t.enabled);
    expect(html).toContain(t.save);
    expect(html).not.toMatch(/checked=""/);
    // Apagado: no muestra los campos del ataque
    expect(html).not.toContain(t.damageMult);
  });

  test("con un ataque guardado muestra sus campos y efectos", () => {
    const html = render(disparo);
    expect(html).toContain(t.damageMult);
    expect(html).toContain('value="1.5"');
    expect(html).toContain('value="Pierna"');
    expect(html).toContain('value="Quebrado"');
    expect(html).toContain(t.thenTitle);
    // Los textos salen del idioma, sin números ni claves sueltas
    expect(html).toContain(t.picks.attacker);
  });

  test("una mejora muestra modificadores y no los campos de ataque", () => {
    const html = render(EXAMPLE_ABILITIES[0]?.combat);
    expect(html).toContain(t.modifiers);
    expect(html).not.toContain(t.damageMult);
  });

  test("un combat que no se puede leer avisa y deja rehacerlo", () => {
    const html = render({ type: "magia", version: 2 });
    expect(html).toContain(t.invalidStored);
    expect(html).toContain('role="alert"');
    expect(html).toContain(t.save);
    expect(render(null)).not.toContain(t.invalidStored);
  });

  test("se apila en una columna en el celular, sin anchos fijos que desborden", () => {
    const html = render(disparo);
    expect(html).toContain("grid-cols-1");
    expect(html).not.toMatch(/\bw-\[\d+px\]/);
  });
});
