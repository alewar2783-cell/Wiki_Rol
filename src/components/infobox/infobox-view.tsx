import { WarningIcon } from "@/components/icons/warning";
import Link from "next/link";
import type { ReactNode } from "react";
import { PropertyAudio } from "@/components/audio/property-audio";
import { es } from "@/i18n/es";
import { HIDDEN_LABEL } from "@/lib/blocks/rich-text";
import { relatedPages, valueText } from "@/lib/infobox/values";
import type { ImageInfo } from "@/server/queries/assets";
import type { Infobox, InfoboxProperty } from "@/server/queries/infobox";
import { ImageTabs } from "./image-tabs";
import { pageHref } from "@/lib/page-path";
import { PageIconView } from "@/components/pages/page-icon-view";
import { hasPageIcon } from "@/lib/theme/page-icon";

/**
 * Marco de la Infobox (PG-02): a la derecha y fija al hacer scroll en el ordenador; arriba y
 * plegable en el móvil.
 */
export function InfoboxFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside
      aria-label={es.infobox.title}
      className="border-wiki-border bg-wiki-panel rounded-wiki wiki-surface self-start border pane-lg:sticky pane-lg:top-2"
    >
      <details open className="group">
        <summary className="text-wiki-muted cursor-pointer px-3 py-2 text-xs pane-lg:hidden">
          {es.infobox.show}
        </summary>
        <div className="flex flex-col gap-3 p-3">
          <h2 className="font-display text-wiki-header-fg text-center text-lg font-bold">
            {title}
          </h2>
          {children}
        </div>
      </details>
    </aside>
  );
}

/** El valor de una propiedad o celda como texto plano (vista previa, ordenar, filtrar). */
export function plainValue(
  property: Pick<InfoboxProperty, "type" | "options" | "value" | "calendar" | "calendarError">,
): string | null {
  return valueText(
    property.type,
    property.options,
    property.value,
    [es.infobox.yes, es.infobox.no],
    property.calendarError ? undefined : property.calendar,
  );
}

/** Las páginas de una relación: enlaces (con vista previa) o ??? si no las ves (DB-06). */
export function RelatedPages({
  value,
  worldSlug,
  compact = false,
}: {
  value: Record<string, unknown> | null;
  worldSlug: string;
  /** En una sola línea (celdas de la tabla). */
  compact?: boolean;
}) {
  const pages = relatedPages(value);
  if (pages.length === 0) return <>{es.infobox.noValue}</>;
  return (
    <span
      className={`flex gap-x-2 gap-y-0.5 ${compact ? "flex-nowrap overflow-hidden whitespace-nowrap" : "flex-wrap"}`}
    >
      {pages.map((page, index) =>
        "id" in page ? (
          <Link
            key={page.id}
            href={pageHref(worldSlug, page.id, page.title)}
            data-mention-id={page.id}
            data-mention-title={page.title}
            className="mention"
          >
            {hasPageIcon(page.icon) && (
              <>
                <PageIconView icon={page.icon} worldSlug={worldSlug} />{" "}
              </>
            )}
            {page.title}
          </Link>
        ) : (
          <span key={`hidden-${index}`} className="mention mention-hidden" data-mention-hidden="">
            {HIDDEN_LABEL}
          </span>
        ),
      )}
    </span>
  );
}

/** El valor de una propiedad para leer (jugadores). */
export function formatValue(
  property: InfoboxProperty,
  images: Record<string, ImageInfo>,
  worldSlug: string,
): ReactNode {
  const value = property.value;
  if (!value) return es.infobox.noValue;
  switch (property.type) {
    case "relation":
      return <RelatedPages value={value} worldSlug={worldSlug} />;
    case "image": {
      const image = typeof value.asset_id === "string" ? images[value.asset_id] : undefined;
      if (!image) return es.infobox.noValue;
      return (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada que caduca
        <img src={image.thumbUrl} alt={property.label} className="rounded-wiki max-h-24" />
      );
    }
    case "audio":
      return typeof value.asset_id === "string" ? (
        <PropertyAudio
          worldSlug={worldSlug}
          propertyId={property.id}
          label={property.label}
          assetId={value.asset_id}
        />
      ) : (
        es.infobox.noValue
      );
    default:
      return plainValue(property) ?? es.infobox.noValue;
  }
}

/** Agrupa las propiedades por sección, respetando el orden. */
export function bySection(properties: InfoboxProperty[]): [string | null, InfoboxProperty[]][] {
  const groups: [string | null, InfoboxProperty[]][] = [];
  for (const property of properties) {
    const last = groups.at(-1);
    if (last && last[0] === property.section) last[1].push(property);
    else groups.push([property.section, [property]]);
  }
  return groups;
}

// La Infobox en solo lectura (jugadores). Solo llega lo que PostgreSQL deja ver.
export function InfoboxView({
  title,
  infobox,
  images,
  worldSlug,
}: {
  title: string;
  infobox: Infobox;
  images: Record<string, ImageInfo>;
  worldSlug: string;
}) {
  if (infobox.images.length === 0 && infobox.properties.length === 0) return null;
  return (
    <InfoboxFrame title={title}>
      <ImageTabs
        tabs={infobox.images.map((image) => ({
          id: image.id,
          label: image.label,
          url: image.assetId ? (images[image.assetId]?.url ?? null) : null,
          caption: image.caption,
        }))}
      />
      {bySection(infobox.properties).map(([section, rows]) => (
        <section key={section ?? "_"} className="flex flex-col gap-1">
          {section && (
            <h3 className="bg-wiki-header text-wiki-header-fg rounded-wiki px-2 py-0.5 text-center text-xs font-bold tracking-wide uppercase">
              {section}
            </h3>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            {rows.map((property) => (
              <div key={property.id} className="contents">
                <dt className="text-wiki-muted flex items-start gap-1 font-bold">
                  {property.label}
                  {!property.knownByActive && (
                    <WarningIcon
                      size={12}
                      className="mt-1 shrink-0 text-[var(--vis-unknown)]"
                      aria-label={es.pages.unknownBanner}
                    />
                  )}
                </dt>
                <dd className="min-w-0 break-words">{formatValue(property, images, worldSlug)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </InfoboxFrame>
  );
}
