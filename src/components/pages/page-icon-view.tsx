import { galleryIconHref, parsePageIcon } from "@/lib/theme/page-icon";
import type { GalleryIcon } from "@/lib/theme/page-icon-gallery";

/** Un ícono de la galería, del color del texto. El dibujo sale de un solo SVG que el navegador baja una vez. */
export function GalleryIconView({ icon, size = "1.2em" }: { icon: GalleryIcon; size?: string }) {
  return (
    <svg
      aria-hidden
      data-page-icon={icon}
      className="inline-block shrink-0 align-[-0.2em]"
      style={{ width: size, height: size }}
    >
      <use href={galleryIconHref(icon)} />
    </svg>
  );
}

// Dibuja el ícono de una página: el de la galería con el color del texto, el emoji como texto, la imagen desde la ruta estable del mundo (siempre la miniatura:
// los íconos son chicos). Sin ícono no dibuja nada, así quien llama decide qué poner en su lugar (`hasPageIcon`).
export function PageIconView({
  icon,
  worldSlug,
  size = "1.2em",
}: {
  icon: string | null | undefined;
  worldSlug: string;
  /** Alto y ancho de la imagen o del ícono de la galería, en cualquier unidad CSS. */
  size?: string;
}) {
  const parsed = parsePageIcon(icon);
  if (parsed.kind === "none") return null;
  if (parsed.kind === "emoji") return <span aria-hidden>{parsed.text}</span>;
  if (parsed.kind === "gallery") return <GalleryIconView icon={parsed.key} size={size} />;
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
