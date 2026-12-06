import { describe, expect, it, vi } from "vitest";
import {
  fullscreenSupported,
  isFullscreen,
  toggleFullscreen,
  type FullscreenDoc,
  type FullscreenEl,
} from "./use-fullscreen";

const el = (request?: () => Promise<void>): FullscreenEl & { id: string } => ({
  id: "box",
  ...(request ? { requestFullscreen: request } : {}),
});

describe("fullscreenSupported", () => {
  it("solo si el navegador lo permite (document.fullscreenEnabled)", () => {
    expect(fullscreenSupported({ fullscreenEnabled: true, fullscreenElement: null })).toBe(true);
    expect(fullscreenSupported({ fullscreenEnabled: false, fullscreenElement: null })).toBe(false);
    expect(fullscreenSupported({ fullscreenElement: null })).toBe(false);
    expect(fullscreenSupported(null)).toBe(false);
  });
});

describe("isFullscreen", () => {
  it("es verdadero solo cuando el elemento en pantalla completa es nuestro contenedor", () => {
    const box = el();
    expect(isFullscreen({ fullscreenElement: box }, box)).toBe(true);
    expect(isFullscreen({ fullscreenElement: el() }, box)).toBe(false);
    expect(isFullscreen({ fullscreenElement: null }, box)).toBe(false);
    expect(isFullscreen({ fullscreenElement: box }, null)).toBe(false);
    expect(isFullscreen(null, box)).toBe(false);
  });
});

describe("toggleFullscreen", () => {
  it("entra con requestFullscreen sobre el contenedor cuando no está en pantalla completa", async () => {
    const request = vi.fn(() => Promise.resolve());
    const box = el(request);
    const doc: FullscreenDoc = { fullscreenEnabled: true, fullscreenElement: null };
    expect(await toggleFullscreen(doc, box)).toBe("entered");
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("sale con exitFullscreen si el contenedor ya está en pantalla completa", async () => {
    const exit = vi.fn(() => Promise.resolve());
    const box = el(() => Promise.resolve());
    const doc: FullscreenDoc = {
      fullscreenEnabled: true,
      fullscreenElement: box,
      exitFullscreen: exit,
    };
    expect(await toggleFullscreen(doc, box)).toBe("exited");
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("sin soporte no hace nada", async () => {
    const request = vi.fn(() => Promise.resolve());
    const off: FullscreenDoc = { fullscreenEnabled: false, fullscreenElement: null };
    const on: FullscreenDoc = { fullscreenEnabled: true, fullscreenElement: null };
    expect(await toggleFullscreen(off, el(request))).toBe("unsupported");
    expect(await toggleFullscreen(on, null)).toBe("unsupported");
    expect(request).not.toHaveBeenCalled();
  });

  it("si el navegador lo rechaza (permisos, gesto) no revienta: avisa que falló", async () => {
    const box = el(() => Promise.reject(new Error("denegado")));
    const doc: FullscreenDoc = { fullscreenEnabled: true, fullscreenElement: null };
    expect(await toggleFullscreen(doc, box)).toBe("failed");
  });
});
