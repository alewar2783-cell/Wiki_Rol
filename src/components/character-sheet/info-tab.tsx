"use client";

import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { ImagesIcon } from "@/components/icons/images";
import { PlusIcon } from "@/components/icons/plus";
import { useState } from "react";
import { es } from "@/i18n/es";
import { isBodyFact } from "@/lib/sheets/stat-groups";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { AddFieldForm } from "./add-field-form";
import { sheetCard } from "./look";
import { FoldSection } from "./fold-section";
import {
  fieldRenderer,
  isArranging,
  isShortFact,
  type ModuleContext,
  SheetModuleView,
} from "./sheet-module";

// La pestaña Información, como en el diseño aprobado: los datos cortos en tarjetas, la galería
// «Aspecto» (las imágenes de las notas) con la descripción al lado, y lo largo en secciones.

/** La clave del campo que describe cómo se ve el personaje. */
const LOOKS_KEY = "apariencia";

// El dato a la derecha y en negrita; se escribe encima, sin caja hasta tocarlo
const factRows =
  "divide-wiki-line [&_label]:text-wiki-muted flex flex-col divide-y [&_input]:border-transparent [&_input]:bg-transparent [&_input]:text-right [&_input]:font-bold [&_input:hover]:border-wiki-glass-line [&_input:focus]:border-wiki-focus [&_span]:font-bold [&_span:first-child]:font-normal";

export type GalleryImage = { url: string; thumbUrl: string; caption: string };

export function InfoTab({
  sheetId,
  modules,
  fieldsOf,
  context,
  gallery,
  name,
}: {
  sheetId: string;
  modules: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  context: ModuleContext;
  /** Las imágenes de las notas de la ficha, en orden. */
  gallery: GalleryImage[];
  /** El nombre del personaje. */
  name: string;
}) {
  const t = es.sheets.info;
  // Un módulo al que se le eligió otra forma («barras», «lista») se dibuja entero y aparte
  const reshaped = (module: SheetModule) => {
    const view = context.arrangement?.data.modules[module.id]?.view;
    return view !== undefined && view !== "cards";
  };
  const usual = modules.filter((module) => !reshaped(module));
  // Los datos cortos en tarjetas, un renglón por dato: «Cuerpo» y, por módulo, lo demás («Carácter»)
  const groups = usual.flatMap((module) => {
    const fields = fieldsOf(module.id);
    const row = fieldRenderer(module, fields, context, sheetId);
    const rowsOf = (list: SheetField[]) =>
      list.map((field) => ({ id: field.id, view: row(field) }));
    const short = fields.filter(isShortFact);
    const body = short.filter(isBodyFact);
    const rest = short.filter((field) => !isBodyFact(field));
    const label = module.key === "trasfondo" ? t.character : module.label;
    const parts = [
      { key: `${module.id}:body`, module, label: t.body, rows: rowsOf(body) },
      { key: module.id, module, label, rows: rowsOf(rest) },
    ];
    // Sin nada corto queda una sola, que es donde se agrega el primer dato
    return short.length === 0 ? parts.slice(1) : parts.filter((part) => part.rows.length > 0);
  });
  const withRows = groups.filter((group) => group.rows.length > 0);
  // Sin ningún dato corto, quien edita igual ve dónde agregar el primero (altura, edad…)
  const facts = withRows.length > 0 || !context.canEdit ? withRows : groups.slice(0, 1);
  const looksModule = usual.find((module) =>
    fieldsOf(module.id).some((field) => field.key === LOOKS_KEY && !isShortFact(field)),
  );
  const looksField = looksModule
    ? fieldsOf(looksModule.id).find((field) => field.key === LOOKS_KEY)
    : undefined;
  const [first, ...rest] = gallery;
  // Lo que no se escribió no ocupa lugar: queda un botón al pie para quien lo puede completar
  const [writing, setWriting] = useState<readonly string[]>([]);
  const arranging = isArranging(context);
  const isBlank = (field: SheetField) =>
    !arranging &&
    !writing.includes(field.id) &&
    field.kind === "text" &&
    !(typeof field.value.text === "string" && field.value.text.trim());
  const blank = context.canEdit
    ? usual.flatMap((module) => fieldsOf(module.id).filter(isBlank))
    : [];
  const looks = looksField && !isBlank(looksField) ? looksField : undefined;
  return (
    <div className="flex flex-col gap-[22px]">
      {facts.length > 0 && (
        <FoldSection
          sheetId={sheetId}
          foldKey="info:facts"
          title={es.sheets.info.facts(name)}
          icon={<IdentificationCardIcon size={20} aria-hidden />}
        >
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-2.5">
            {facts.map(({ key, module, label, rows }, index) => (
              <div key={key} className={`${sheetCard} px-3 py-2`}>
                <h3 className="t-label mb-1">{label}</h3>
                <div className={factRows}>
                  {rows.map(({ id, view }) => (
                    <div key={id}>{view}</div>
                  ))}
                </div>
                {/* Una vez por módulo, en su última tarjeta */}
                {context.canEdit && facts[index + 1]?.module !== module && (
                  <div className="mt-1.5">
                    <AddFieldForm
                      moduleLabel={module.label}
                      onAdd={(...added) => context.onAdd(module.id, ...added)}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </FoldSection>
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
                className={`${sheetCard} px-3.5 py-3 ${first ? "pane-md:col-span-2" : "pane-md:col-span-3"}`}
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
        if (reshaped(module)) {
          return (
            <SheetModuleView
              key={module.id}
              module={module}
              fields={fieldsOf(module.id)}
              context={context}
              foldIn={sheetId}
              variant="cards"
            />
          );
        }
        const long = fieldsOf(module.id).filter(
          (field) => !isShortFact(field) && field !== looks && !isBlank(field),
        );
        // «Agregar dato» va una sola vez por módulo: en su tarjeta de datos cortos, si la tiene
        const inFacts = facts.some((group) => group.module.id === module.id);
        if (long.length === 0 && (inFacts || !arranging)) return null;
        return (
          <SheetModuleView
            key={module.id}
            module={module}
            fields={long}
            context={context}
            foldIn={sheetId}
            allowAdd={!inFacts}
            variant="cards"
          />
        );
      })}
      {blank.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-wiki-muted text-[13.5px]">{t.missing}</span>
          {blank.map((field) => (
            <button
              key={field.id}
              type="button"
              aria-label={t.write(field.label)}
              onClick={() => setWriting([...writing, field.id])}
              className="border-wiki-glass-line-strong text-wiki-muted hover:text-wiki-text hover:border-wiki-focus inline-flex h-7 items-center gap-1.5 rounded-full border border-dashed px-2.5 text-xs font-bold pointer-coarse:h-11 pointer-coarse:px-3.5"
            >
              <PlusIcon size={13} aria-hidden />
              {field.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Figure({ image, className }: { image: GalleryImage; className: string }) {
  return (
    <figure className={`${sheetCard} relative overflow-hidden ${className}`}>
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
