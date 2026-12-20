"use client";

import { ImagesIcon } from "@/components/icons/images";
import { es } from "@/i18n/es";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { FoldSection } from "./fold-section";
import { fieldRenderer, isShortFact, type ModuleContext, SheetModuleView } from "./sheet-module";

// La pestaña Información, como en el diseño aprobado: los datos cortos en tarjetas, la galería
// «Aspecto» (las imágenes de las notas) con la descripción al lado, y lo largo en secciones.

/** La clave del campo que describe cómo se ve el personaje. */
const LOOKS_KEY = "apariencia";

export type GalleryImage = { url: string; thumbUrl: string; caption: string };

export function InfoTab({
  sheetId,
  modules,
  fieldsOf,
  context,
  gallery,
}: {
  sheetId: string;
  modules: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  context: ModuleContext;
  /** Las imágenes de las notas de la ficha, en orden. */
  gallery: GalleryImage[];
}) {
  const facts = modules.flatMap((module) => {
    const fields = fieldsOf(module.id);
    const row = fieldRenderer(module, fields, context, sheetId);
    return fields.filter(isShortFact).map((field) => ({ field, view: row(field, true) }));
  });
  const looksModule = modules.find((module) =>
    fieldsOf(module.id).some((field) => field.key === LOOKS_KEY && !isShortFact(field)),
  );
  const looks = looksModule
    ? fieldsOf(looksModule.id).find((field) => field.key === LOOKS_KEY)
    : undefined;
  const [first, ...rest] = gallery;
  return (
    <div className="flex flex-col gap-[26px]">
      {facts.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 pane-md:grid-cols-3 pane-xl:grid-cols-6">
          {facts.map(({ field, view }) => (
            <div
              key={field.id}
              className="bg-wiki-canvas rounded-[var(--wiki-radius-panel)] px-3.5 py-2.5"
            >
              {view}
            </div>
          ))}
        </div>
      )}
      {(first || looks) && (
        <FoldSection
          sheetId={sheetId}
          foldKey="info:looks"
          title={es.sheets.info.looks}
          icon={<ImagesIcon size={20} aria-hidden />}
        >
          <div className="grid gap-2.5 pane-md:grid-cols-[1.1fr_1fr_1fr]">
            {first && (
              <Figure
                image={first}
                className="aspect-[3/4] pane-md:row-span-2 pane-md:aspect-auto"
              />
            )}
            {rest.slice(0, 2).map((image, index) => (
              <Figure key={index} image={image} className="aspect-square" />
            ))}
            {looks && looksModule && (
              <div
                className={`bg-wiki-canvas rounded-[var(--wiki-radius-panel)] border-l-[3px] border-[color-mix(in_srgb,var(--vis-private)_70%,transparent)] px-4 py-3 ${first ? "pane-md:col-span-2" : "pane-md:col-span-3"}`}
              >
                {fieldRenderer(looksModule, fieldsOf(looksModule.id), context, sheetId)(looks)}
              </div>
            )}
          </div>
          {rest.length > 2 && (
            <div className="mt-2.5 grid grid-cols-3 gap-2.5 pane-md:grid-cols-6">
              {rest.slice(2).map((image, index) => (
                <Figure key={index} image={image} className="aspect-square" />
              ))}
            </div>
          )}
        </FoldSection>
      )}
      {modules.map((module) => {
        const long = fieldsOf(module.id).filter((field) => !isShortFact(field) && field !== looks);
        if (long.length === 0 && !context.canEdit) return null;
        return (
          <SheetModuleView
            key={module.id}
            module={module}
            fields={long}
            context={context}
            foldIn={sheetId}
            variant="cards"
          />
        );
      })}
    </div>
  );
}

function Figure({ image, className }: { image: GalleryImage; className: string }) {
  return (
    <figure
      className={`bg-wiki-canvas relative overflow-hidden rounded-[var(--wiki-radius-panel)] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- imágenes del almacenamiento, con tamaño libre */}
      <img
        src={image.url}
        alt={image.caption}
        loading="lazy"
        className="absolute inset-0 size-full object-cover object-[center_15%]"
      />
      {image.caption && (
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pt-6 pb-2 text-xs font-semibold text-white">
          {image.caption}
        </figcaption>
      )}
    </figure>
  );
}
