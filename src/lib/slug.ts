// Convierte un nombre en un "slug": la parte legible de una dirección web.
// "Las Tierras de Ébano" → "las-tierras-de-ebano"  (se usa en /w/las-tierras-de-ebano)

export const MAX_SLUG_LENGTH = 60;

export function slugify(text: string): string {
  return (
    text
      // separa las letras de sus tildes ("é" → "e" + "´") y quita las tildes
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      // todo lo que no sea letra o número pasa a ser un guion
      .replace(/[^a-z0-9]+/g, "-")
      // sin guiones al principio ni al final
      .replace(/^-+|-+$/g, "")
      .slice(0, MAX_SLUG_LENGTH)
      .replace(/-+$/g, "")
  );
}
