import { describe, expect, test } from "vitest";
import { type BlockType, blockContentSchemas } from "@/lib/blocks/schema";
import { propertyConfigSchema } from "@/lib/infobox/schema";
import { CARD_TYPE_IDS } from "@/lib/panels/card-types";
import { isGalleryIcon } from "@/lib/theme/page-icon-gallery";
import { BASE_TEMPLATES, baseContent } from "./base";

describe("base de fábrica", () => {
  test("hay una por tipo del menú Tarjeta, con claves que no se repiten", () => {
    expect(BASE_TEMPLATES.map((one) => one.kind).sort()).toEqual([...CARD_TYPE_IDS].sort());
    expect(new Set(BASE_TEMPLATES.map((one) => one.key)).size).toBe(BASE_TEMPLATES.length);
  });

  test.each(BASE_TEMPLATES.map((one) => [one.name, one] as const))("%s es válida", (_, one) => {
    expect(isGalleryIcon(one.icon.replace("icon:", ""))).toBe(true);
    expect(one.icon.length).toBeLessThanOrEqual(16);
    expect(one.description.length).toBeLessThanOrEqual(300);
    const { blocks, infobox } = baseContent(one);
    for (const block of blocks) {
      const schema = blockContentSchemas[block.type as BlockType];
      expect(schema.safeParse(block.content).success).toBe(true);
    }
    const keys = infobox.properties.map((property) => property.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const property of infobox.properties) {
      expect(property.key).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
      expect(propertyConfigSchema.safeParse(property.config).success).toBe(true);
    }
  });

  test("lo del GM nace oculto, dentro de un panel oculto", () => {
    for (const one of BASE_TEMPLATES) {
      const { blocks, infobox } = baseContent(one);
      const secret = one.sections.filter((section) => section.gm).map((section) => section.title);
      expect(secret.length).toBeGreaterThan(0);
      const hidden = blocks.filter((block) => block.visibility === "gm");
      expect(hidden.map((block) => (block.content as { title: string }).title)).toEqual(secret);
      for (const [index, field] of one.fields.entries()) {
        const expected = field.gm ? "gm" : "all";
        expect(infobox.properties[index]).toMatchObject({
          visibility: expected,
          value_visibility: expected,
        });
      }
    }
  });
});
