import { describe, expect, it } from "vitest";
import { audioExtension, checkAudioFile, MAX_AUDIO_BYTES, WARN_AUDIO_BYTES } from "./files";

const MB = 1024 * 1024;

describe("checkAudioFile", () => {
  it("acepta un mp3 normal", () => {
    expect(checkAudioFile({ name: "a.mp3", type: "audio/mpeg", size: 1000 })).toEqual({
      ok: true,
      mime: "audio/mpeg",
      warn: false,
    });
  });

  it("normaliza audio/mp3 a audio/mpeg", () => {
    const result = checkAudioFile({ name: "a.mp3", type: "audio/mp3", size: 1000 });
    expect(result).toMatchObject({ ok: true, mime: "audio/mpeg" });
  });

  it("si el navegador no da tipo, lo infiere de la extensión", () => {
    expect(checkAudioFile({ name: "voz.m4a", type: "", size: 1000 })).toMatchObject({
      ok: true,
      mime: "audio/mp4",
    });
    expect(checkAudioFile({ name: "VOZ.OGG", type: "", size: 1000 })).toMatchObject({
      ok: true,
      mime: "audio/ogg",
    });
  });

  it("si el navegador da un tipo genérico, también se infiere de la extensión", () => {
    expect(
      checkAudioFile({ name: "voz.mp3", type: "application/octet-stream", size: 1000 }),
    ).toMatchObject({ ok: true, mime: "audio/mpeg" });
    expect(
      checkAudioFile({ name: "voz.exe", type: "application/octet-stream", size: 1000 }),
    ).toEqual({ ok: false, reason: "type" });
  });

  it("avisa desde 10 MB y rechaza más de 20 MB", () => {
    expect(WARN_AUDIO_BYTES).toBe(10 * MB);
    expect(MAX_AUDIO_BYTES).toBe(20 * MB);
    expect(checkAudioFile({ name: "a.mp3", type: "audio/mpeg", size: 11 * MB })).toMatchObject({
      ok: true,
      warn: true,
    });
    expect(checkAudioFile({ name: "a.mp3", type: "audio/mpeg", size: 21 * MB })).toEqual({
      ok: false,
      reason: "tooBig",
    });
  });

  it("rechaza un archivo vacío y un formato que no es audio permitido", () => {
    expect(checkAudioFile({ name: "a.mp3", type: "audio/mpeg", size: 0 })).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(checkAudioFile({ name: "x.flac", type: "audio/flac", size: 100 })).toEqual({
      ok: false,
      reason: "type",
    });
  });
});

describe("audioExtension", () => {
  it("elige la extensión por tipo", () => {
    expect(audioExtension("audio/x-wav")).toBe("wav");
    expect(audioExtension("audio/mpeg")).toBe("mp3");
    expect(audioExtension("audio/x-m4a")).toBe("m4a");
  });
});
