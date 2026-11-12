import { beforeEach, describe, expect, it } from "vitest";
import { useAppliedImages } from "./pending";

const info = (n: number) => ({
  assetId: `asset-${n}`,
  fromAssetId: "asset-0",
  url: `/u/${n}`,
  thumbUrl: `/t/${n}`,
  width: 100 + n,
  height: 50 + n,
});

describe("useAppliedImages", () => {
  beforeEach(() => {
    useAppliedImages.setState({ applied: {} });
  });

  it("publish y luego take devuelve y borra las coincidencias", () => {
    useAppliedImages.getState().publish("a", info(1));
    useAppliedImages.getState().publish("b", info(2));
    expect(useAppliedImages.getState().take(["a"])).toEqual({ a: info(1) });
    // «b» sigue pendiente
    expect(useAppliedImages.getState().applied).toEqual({ b: info(2) });
  });

  it("un segundo take devuelve {}", () => {
    useAppliedImages.getState().publish("a", info(1));
    useAppliedImages.getState().take(["a"]);
    expect(useAppliedImages.getState().take(["a"])).toEqual({});
  });

  it("ignora ids que no están publicados", () => {
    expect(useAppliedImages.getState().take(["nada"])).toEqual({});
  });

  it("publicar otra vez el mismo bloque se queda con lo último, encadenando desde el primer origen", () => {
    useAppliedImages.getState().publish("a", info(1)); // asset-0 -> asset-1
    useAppliedImages.getState().publish("a", { ...info(3), fromAssetId: "asset-1" }); // asset-1 -> asset-3
    expect(useAppliedImages.getState().take(["a"])).toEqual({
      a: { ...info(3), fromAssetId: "asset-0" },
    });
  });

  it("aplicar y volver a la original antes de recoger deja un aviso que ya no cambia nada (de 0 a 0)", () => {
    useAppliedImages.getState().publish("a", info(1)); // asset-0 -> asset-1
    useAppliedImages.getState().publish("a", { ...info(0), fromAssetId: "asset-1" }); // asset-1 -> asset-0
    const taken = useAppliedImages.getState().take(["a"]);
    expect(taken.a?.assetId).toBe("asset-0");
    expect(taken.a?.fromAssetId).toBe("asset-0");
  });

  it("dos publicaciones que no se encadenan: gana la última tal cual", () => {
    useAppliedImages.getState().publish("a", info(1));
    useAppliedImages.getState().publish("a", { ...info(3), fromAssetId: "asset-9" });
    expect(useAppliedImages.getState().take(["a"])).toEqual({
      a: { ...info(3), fromAssetId: "asset-9" },
    });
  });
});
