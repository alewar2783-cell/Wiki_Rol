import { describe, expect, it } from "vitest";
import { draftAfterGenerate, pruneDraft, roomValues, type RoomDraft } from "./room-draft";
import type { Room } from "./types";

const room: Room = {
  id: "r1",
  x: 0,
  y: 0,
  w: 2,
  h: 2,
  name: "Cripta",
  roomType: "chamber",
  danger: "medium",
  light: "dim",
  lengthText: "6 m",
  widthText: "4 m",
  heightText: "3 m",
  readAloud: "Huele a humedad.",
  description: "Paredes de piedra.",
  gmNotes: "Hay una trampa.",
};

describe("roomValues", () => {
  it("toma los campos de la sala con el formato de guardado", () => {
    expect(roomValues(room)).toEqual({
      name: "Cripta",
      room_type: "chamber",
      danger: "medium",
      light: "dim",
      length_text: "6 m",
      width_text: "4 m",
      height_text: "3 m",
      read_aloud: "Huele a humedad.",
      description: "Paredes de piedra.",
      gm_notes: "Hay una trampa.",
    });
  });
});

describe("pruneDraft", () => {
  const saved = roomValues(room);

  it("suelta lo igual y conserva lo distinto", () => {
    const draft: RoomDraft = { name: "Cripta", description: "Texto nuevo" };
    expect(pruneDraft(draft, saved)).toEqual({ description: "Texto nuevo" });
  });

  it("devuelve el mismo objeto si nada cambió", () => {
    const draft: RoomDraft = { name: "Otra", description: "Texto nuevo" };
    expect(pruneDraft(draft, saved)).toBe(draft);
  });
});

describe("draftAfterGenerate", () => {
  it("conserva name, room_type y gm_notes y suelta el resto", () => {
    const draft: RoomDraft = {
      name: "Cripta",
      room_type: "boss",
      gm_notes: "Secreto",
      danger: "high",
      light: "dark",
      length_text: "8 m",
      read_aloud: "Texto",
      description: "Desc",
    };
    expect(draftAfterGenerate(draft)).toEqual({
      name: "Cripta",
      room_type: "boss",
      gm_notes: "Secreto",
    });
  });
});
