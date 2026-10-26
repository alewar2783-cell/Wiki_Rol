import { describe, expect, it } from "vitest";
import { describeVisibility, isRestricted, visibilityValueSchema } from "./visibility";

const groups = {
  campaigns: [{ id: "c", label: "La guerra del norte" }],
  playthroughs: [{ id: "p", label: "Los Lobos (La guerra del norte)" }],
  characters: [{ id: "x", label: "Lyra (Ana)" }],
  participations: [{ id: "q", label: "Lyra · Los Lobos" }],
};
const texts = {
  hidden: "Oculto",
  inherited: "Como la página",
  revealedTo: "Revelado a:",
  nobody: "Solo el GM",
};

describe("describeVisibility", () => {
  it("describe oculto y heredado", () => {
    expect(describeVisibility({ visibility: "gm", visibleTo: [] }, groups, texts)).toBe("Oculto");
    expect(describeVisibility({ visibility: "all", visibleTo: [] }, groups, texts)).toBe(
      "Como la página",
    );
  });

  it("lista a quién se reveló, con nombres", () => {
    expect(describeVisibility({ visibility: "custom", visibleTo: ["q", "c"] }, groups, texts)).toBe(
      "Revelado a: Lyra · Los Lobos, La guerra del norte",
    );
  });

  it("revelado a nadie todavía = solo el GM", () => {
    expect(describeVisibility({ visibility: "custom", visibleTo: [] }, groups, texts)).toBe(
      "Solo el GM",
    );
  });
});

describe("isRestricted y esquema", () => {
  it("solo oculto o revelado a algunos llevan indicador", () => {
    expect(isRestricted({ visibility: "all", visibleTo: [] })).toBe(false);
    expect(isRestricted({ visibility: "custom", visibleTo: [] })).toBe(true);
  });

  it("no acepta 'private' ni ids inventados", () => {
    expect(visibilityValueSchema.safeParse({ visibility: "private", visibleTo: [] }).success).toBe(
      false,
    );
    expect(
      visibilityValueSchema.safeParse({ visibility: "custom", visibleTo: ["x"] }).success,
    ).toBe(false);
  });
});
