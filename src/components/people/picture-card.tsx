import Link from "next/link";
import type { ReactNode } from "react";

/** Una tarjeta con la imagen de fondo y el texto al pie, sobre un velo del color del tema. */
export function PictureCard({
  href,
  title,
  image,
  shape,
  fallback,
  dashed = false,
  children,
}: {
  href: string;
  title: string;
  image: string | null;
  shape: "portrait" | "landscape";
  /** Qué se ve cuando no hay imagen. */
  fallback: ReactNode;
  dashed?: boolean;
  children?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`bg-wiki-control text-wiki-text hover:border-wiki-glass-line-strong relative flex w-full flex-col justify-end overflow-hidden rounded-[var(--wiki-radius-panel)] border ${
        shape === "portrait" ? "aspect-[3/4]" : "aspect-[4/3]"
      } ${dashed ? "border-wiki-gm-line border-dashed" : "border-wiki-glass-line"}`}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada o ruta estable que redirige a una
        <img
          src={image}
          alt=""
          loading="lazy"
          className={`absolute inset-0 size-full object-cover ${shape === "portrait" ? "object-[center_18%]" : ""}`}
        />
      ) : (
        <span aria-hidden className="text-wiki-muted absolute inset-0 grid place-items-center">
          {fallback}
        </span>
      )}
      <span
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(180deg,transparent_25%,color-mix(in_srgb,var(--wiki-bg)_88%,transparent))]"
      />
      <span className="relative block px-3 py-2.5">
        <span className="font-display block text-[19px] leading-[1.15] font-bold break-words">
          {title}
        </span>
        {children}
      </span>
    </Link>
  );
}
