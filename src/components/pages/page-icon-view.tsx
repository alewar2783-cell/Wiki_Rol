import { parsePageIcon } from "@/lib/theme/page-icon";

// Dibuja el ícono de una página: el emoji como texto, la imagen desde la ruta estable del mundo (siempre la miniatura:
// los íconos son chicos). Sin ícono no dibuja nada, así quien llama decide qué poner en su lugar (`hasPageIcon`).
export function PageIconView({
  icon,
  worldSlug,
  size = "1.2em",
}: {
  icon: string | null | undefined;
  worldSlug: string;
  /** Alto y ancho de la imagen, en cualquier unidad CSS. */
  size?: string;
}) {
  const parsed = parsePageIcon(icon);
  if (parsed.kind === "none") return null;
  if (parsed.kind === "emoji") return <span aria-hidden>{parsed.text}</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/w/${worldSlug}/imagen/${parsed.assetId}?t=thumb`}
      alt=""
      width={20}
      height={20}
      loading="lazy"
      className="inline-block shrink-0 rounded-sm object-cover align-[-0.2em]"
      style={{ width: size, height: size }}
    />
  );
}
