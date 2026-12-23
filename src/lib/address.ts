/** Un tramo de la dirección tal como lo escribió la persona; null si viene mal escrito (un «%» suelto). */
export function readSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}
