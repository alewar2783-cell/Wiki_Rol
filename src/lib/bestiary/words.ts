import type { Gender } from "./types";

// Palabras: mayúsculas, sin tildes, femenino probable y números como se escriben en español.

export const lowerFirst = (text: string) =>
  text ? text.charAt(0).toLocaleLowerCase("es") + text.slice(1) : text;
export const upperFirst = (text: string) =>
  text ? text.charAt(0).toLocaleUpperCase("es") + text.slice(1) : text;

/** Para comparar: minúsculas y sin tildes, pero la ñ sigue siendo ñ. */
export const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/ñ/g, "\u0001")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0001/g, "ñ")
    .trim();

export const sameName = (a: string, b: string) => plain(a) === plain(b);

/** 1.5 → «1,5»; -2 → «−2». */
export const formatNumber = (value: number) =>
  String(Math.round(value * 100) / 100)
    .replace(".", ",")
    .replace("-", "−");
export const signed = (value: number) => (value < 0 ? "−" : "+") + formatNumber(Math.abs(value));

/** Un número escrito a mano, con coma o punto; null si no lo es. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace("−", "-").replace(",", ".");
  if (!/^[+-]?\d+(\.\d+)?$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

/** El femenino probable de una palabra: acorazado → acorazada, volador → voladora, de hielo → de hielo. */
export function feminineOf(text: string): string {
  if (/\s/.test(text.trim())) return text;
  if (/or$/i.test(text)) return `${text}a`;
  return text.replace(/o$/i, "a");
}
/** El género probable de un nombre, por la última letra de su primera palabra. */
export const genderOf = (text: string): Gender =>
  /a$/i.test(text.trim().split(/\s+/)[0] ?? "") ? "f" : "m";

/** «espada, escudo y armadura»; «hacha e iris». */
export function joinWords(words: string[]): string {
  if (words.length < 2) return words[0] ?? "";
  const last = words[words.length - 1]!;
  return `${words.slice(0, -1).join(", ")} ${/^h?i(?![ae])/i.test(plain(last)) ? "e" : "y"} ${last}`;
}
