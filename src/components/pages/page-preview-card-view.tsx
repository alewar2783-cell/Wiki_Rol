import { FileTextIcon } from "@/components/icons/file-text";
import { WarningIcon } from "@/components/icons/warning";
import Link from "next/link";
import { es } from "@/i18n/es";
import { crumbsLabel } from "@/lib/links/mentions";
import { pageHref } from "@/lib/page-path";
import { hasPageIcon } from "@/lib/theme/page-icon";
import type { PagePreview } from "@/server/actions/links";
import { PageIconView } from "./page-icon-view";

// El contenido de la tarjeta de vista previa de una página (sin el contenedor posicionado):
// lo usan las menciones del texto y el grafo de conexiones.
export function PagePreviewCardView({
  preview,
  worldSlug,
}: {
  preview: PagePreview | null | "loading";
  worldSlug: string;
}) {
  return (
    <>
      {preview === "loading" && (
        <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewLoading}</p>
      )}
      {preview === null && (
        <p className="text-wiki-muted p-3 text-sm">{es.mentions.previewUnavailable}</p>
      )}
      {preview && preview !== "loading" && (
        <>
          {preview.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- URL firmada que caduca
            <img src={preview.imageUrl} alt="" className="h-32 w-full object-cover" />
          )}
          <div className="flex flex-col gap-2 p-3">
            <div>
              <Link
                href={pageHref(worldSlug, preview.id, preview.title)}
                className="font-display text-wiki-accent flex items-center gap-2 text-lg font-bold hover:underline"
              >
                {hasPageIcon(preview.icon) ? (
                  <PageIconView icon={preview.icon} worldSlug={worldSlug} />
                ) : (
                  <FileTextIcon size={16} />
                )}
                <span className="min-w-0 truncate">{preview.title}</span>
              </Link>
              {preview.crumbs.length > 0 && (
                <p className="text-wiki-muted truncate text-xs">{crumbsLabel(preview.crumbs)}</p>
              )}
            </div>
            {!preview.knownByActive && (
              <p className="flex items-center gap-1 text-xs text-[var(--vis-unknown)]">
                <WarningIcon size={12} /> {es.pages.unknownBanner}
              </p>
            )}
            {preview.summary && <p className="line-clamp-4 text-sm">{preview.summary}</p>}
            {preview.properties.length > 0 && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                {preview.properties.map((property) => (
                  <div key={property.label} className="contents">
                    <dt className="text-wiki-muted">{property.label}</dt>
                    <dd className="truncate">{property.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <Link
              href={pageHref(worldSlug, preview.id, preview.title)}
              className="text-wiki-link self-start text-xs hover:underline"
            >
              {es.mentions.previewOpen} →
            </Link>
          </div>
        </>
      )}
    </>
  );
}
