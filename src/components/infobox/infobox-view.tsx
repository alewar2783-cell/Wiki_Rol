import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { es } from "@/i18n/es";
import type { ImageInfo } from "@/server/queries/assets";
import type { Infobox, InfoboxProperty } from "@/server/queries/infobox";
import { ImageTabs } from "./image-tabs";

/**
 * Marco de la Infobox (PG-02): a la derecha y fija al hacer scroll en el ordenador; arriba y
 * plegable en el móvil.
 */
export function InfoboxFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside
      aria-label={es.infobox.title}
      className="border-wiki-border bg-wiki-panel rounded-wiki self-start border lg:sticky lg:top-20"
    >
      <details open className="group">
        <summary className="text-wiki-muted cursor-pointer px-3 py-2 text-xs lg:hidden">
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

/** El valor de una propiedad como texto para leer (jugadores y vista previa). */
export function formatValue(
  property: InfoboxProperty,
  images: Record<string, ImageInfo>,
): ReactNode {
  const value = property.value;
  if (!value) return es.infobox.noValue;
  switch (property.type) {
    case "text":
      return typeof value.text === "string" && value.text ? value.text : es.infobox.noValue;
    case "number":
      return typeof value.number === "number"
        ? value.number.toLocaleString("es")
        : es.infobox.noValue;
    case "checkbox":
      return value.checked === true ? es.infobox.yes : es.infobox.no;
    case "select":
      return (
        property.options.find((option) => option.id === value.option_id)?.label ??
        es.infobox.noValue
      );
    case "image": {
      const image = typeof value.asset_id === "string" ? images[value.asset_id] : undefined;
      if (!image) return es.infobox.noValue;
      return (
        // eslint-disable-next-line @next/next/no-img-element -- URL firmada que caduca
        <img src={image.thumbUrl} alt={property.label} className="rounded-wiki max-h-24" />
      );
    }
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
}: {
  title: string;
  infobox: Infobox;
  images: Record<string, ImageInfo>;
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
                    <AlertTriangle
                      size={12}
                      className="mt-1 shrink-0 text-[var(--vis-unknown)]"
                      aria-label={es.pages.unknownBanner}
                    />
                  )}
                </dt>
                <dd className="min-w-0 break-words">{formatValue(property, images)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </InfoboxFrame>
  );
}
