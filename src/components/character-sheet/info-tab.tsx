"use client";

import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import { ArrowRightIcon } from "@/components/icons/arrow-right";
import { ArrowsOutIcon } from "@/components/icons/arrows-out";
import { CheckIcon } from "@/components/icons/check";
import { IdentificationCardIcon } from "@/components/icons/identification-card";
import { ImagesIcon } from "@/components/icons/images";
import { PlusIcon } from "@/components/icons/plus";
import { type ReactNode, useState } from "react";
import { es } from "@/i18n/es";
import { sheetExtras } from "@/i18n/sheet-extras";
import {
  type Arrangement,
  chooseImageSize,
  EMPTY_ARRANGEMENT,
  type ImageSize,
  imageSizes,
  moveInOrder,
  orderBy,
} from "@/lib/sheets/arrangement";
import { isBodyFact } from "@/lib/sheets/stat-groups";
import type { SheetField, SheetModule } from "@/lib/sheets/variables";
import { AddFieldForm } from "./add-field-form";
import { sheetCard } from "./look";
import { FoldSection } from "./fold-section";
import {
  fieldRenderer,
  fieldSorter,
  isArranging,
  isShortFact,
  moduleSorter,
  type ModuleContext,
  SheetModuleView,
  sortableFields,
} from "./sheet-module";
import { SortItem, SortList } from "./sortable";

// La pestaña Información, como en el diseño aprobado: los datos cortos en tarjetas, la galería
// «Aspecto» (las imágenes de las notas) con la descripción al lado, y lo largo en secciones.

/** La clave del campo que describe cómo se ve el personaje. */
const LOOKS_KEY = "apariencia";

// El dato a la derecha y en negrita; se escribe encima, sin caja hasta tocarlo
const factRows =
  "divide-wiki-line [&_label]:text-wiki-muted flex flex-col divide-y [&_input]:border-transparent [&_input]:bg-transparent [&_input]:text-right [&_input]:font-bold [&_input:hover]:border-wiki-glass-line [&_input:focus]:border-wiki-focus [&_span]:font-bold [&_span:first-child]:font-normal";

export type GalleryImage = { assetId: string; url: string; thumbUrl: string; caption: string };

export function InfoTab({
  sheetId,
  modules,
  fieldsOf,
  context,
  gallery,
  name,
  images = EMPTY_ARRANGEMENT,
  arrangeImages,
}: {
  sheetId: string;
  modules: SheetModule[];
  fieldsOf: (moduleId: string) => SheetField[];
  context: ModuleContext;
  /** Las imágenes de las notas de la ficha, en orden. */
  gallery: GalleryImage[];
  /** El nombre del personaje. */
  name: string;
  /** El orden y el tamaño que eligió el dueño. */
  images?: Pick<Arrangement, "imageOrder" | "imageSizes">;
  /**
   * Acomodarlas: solo el dueño. El GM también ve las imágenes ocultas, y el orden guardado (que el jugador recibe) las
   * delataría.
   */
  arrangeImages?: (edit: (current: Arrangement) => Arrangement) => void;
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
      {
        key: `${module.id}:body`,
        module,
        label: t.body,
        rows: rowsOf(body),
        ids: sortableFields(body),
      },
      { key: module.id, module, label, rows: rowsOf(rest), ids: sortableFields(rest) },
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
  const [movingImages, setMovingImages] = useState(false);
  const moving = movingImages && arrangeImages !== undefined;
  const arranged =
    moving || images.imageOrder.length > 0 || Object.keys(images.imageSizes).length > 0;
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
            {facts.map(({ key, module, label, rows, ids }, index) => (
              <div key={key} className={`${sheetCard} px-3 py-2`}>
                <h3 className="t-label mb-1">{label}</h3>
                <SortList
                  kind="field"
                  ids={ids}
                  onOrder={fieldSorter(module, context)}
                  className={factRows}
                >
                  {rows.map(({ id, view }) => (
                    <SortItem key={id} id={id}>
                      {view}
                    </SortItem>
                  ))}
                </SortList>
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
          actions={
            arrangeImages &&
            first && (
              <button
                type="button"
                aria-pressed={moving}
                onClick={() => setMovingImages(!moving)}
                className="btn btn-sm pointer-coarse:min-h-11"
              >
                {moving ? (
                  <CheckIcon size={14} aria-hidden />
                ) : (
                  <ArrowsOutIcon size={14} aria-hidden />
                )}
                {moving ? sheetExtras.gallery.done : sheetExtras.gallery.arrange}
              </button>
            )
          }
        >
          {arranged && first && (
            <ArrangedGallery
              gallery={gallery}
              images={images}
              change={moving ? arrangeImages : undefined}
            />
          )}
          <div className="grid gap-2.5 pane-md:grid-cols-[1.1fr_1fr_1fr]">
            {!arranged && first && (
              <Figure
                image={first}
                className="aspect-[3/4] pane-md:row-span-2 pane-md:aspect-auto"
              />
            )}
            {!arranged &&
              rest
                .slice(0, 2)
                .map((image, index) => (
                  <Figure key={index} image={image} className="aspect-square" />
                ))}
            {looks && looksModule && (
              <div
                className={`${sheetCard} px-3.5 py-3 ${first && !arranged ? "pane-md:col-span-2" : "pane-md:col-span-3"}`}
              >
                {fieldRenderer(looksModule, fieldsOf(looksModule.id), context, sheetId)(looks)}
              </div>
            )}
          </div>
          {!arranged && rest.length > 2 && (
            <div className="mt-2.5 grid grid-cols-3 gap-2.5 pane-md:grid-cols-6">
              {rest.slice(2).map((image, index) => (
                <Figure key={index} image={image} className="aspect-square" />
              ))}
            </div>
          )}
        </FoldSection>
      )}
      <SortList
        kind="module"
        ids={modules.map((module) => module.id)}
        onOrder={moduleSorter(context)}
        className="flex flex-col gap-[22px] empty:hidden"
      >
        {modules.map((module) => {
          if (reshaped(module)) {
            return (
              <SortItem key={module.id} id={module.id}>
                <SheetModuleView
                  module={module}
                  fields={fieldsOf(module.id)}
                  context={context}
                  foldIn={sheetId}
                  variant="cards"
                />
              </SortItem>
            );
          }
          const long = fieldsOf(module.id).filter(
            (field) => !isShortFact(field) && field !== looks && !isBlank(field),
          );
          // «Agregar dato» va una sola vez por módulo: en su tarjeta de datos cortos, si la tiene
          const inFacts = facts.some((group) => group.module.id === module.id);
          if (long.length === 0 && (inFacts || !arranging)) return null;
          return (
            <SortItem key={module.id} id={module.id}>
              <SheetModuleView
                module={module}
                fields={long}
                context={context}
                foldIn={sheetId}
                allowAdd={!inFacts}
                variant="cards"
              />
            </SortItem>
          );
        })}
      </SortList>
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

const SPANS: Record<ImageSize, string> = { wide: "col-span-2", tall: "row-span-2" };

/** «Aspecto» como la acomodó el dueño: en su orden, con imágenes chicas, anchas y altas. */
function ArrangedGallery({
  gallery,
  images,
  change,
}: {
  gallery: GalleryImage[];
  images: Pick<Arrangement, "imageOrder" | "imageSizes">;
  /** Está acomodando: aparecen las flechas y el tamaño. */
  change?: (edit: (current: Arrangement) => Arrangement) => void;
}) {
  const t = sheetExtras.gallery;
  // Una imagen repetida en las notas se acomoda una sola vez
  const unique = [...new Map(gallery.map((image) => [image.assetId, image])).values()];
  const shown = orderBy(
    unique.map((image) => ({ id: image.assetId, image })),
    images.imageOrder,
  );
  const ids = shown.map((one) => one.id);
  const tool =
    "rounded-wiki grid size-8 shrink-0 place-items-center bg-black/60 text-white disabled:opacity-40 pointer-coarse:size-11";
  return (
    <>
      {change && <p className="text-wiki-muted mb-2 text-xs">{t.hint}</p>}
      <div className="mb-2.5 grid auto-rows-[170px] grid-cols-2 gap-2.5 pane-md:grid-cols-4">
        {shown.map(({ id, image }, index) => {
          const size = images.imageSizes[id];
          const name = image.caption || t.image(index);
          const move = (step: 1 | -1) =>
            change?.((current) => ({
              ...current,
              imageOrder: moveInOrder(current.imageOrder, ids, id, step),
            }));
          return (
            <Figure key={id} image={image} className={size ? SPANS[size] : ""}>
              {change && (
                <div className="absolute inset-x-0 top-0 flex flex-wrap items-center gap-1 p-1.5">
                  <button
                    type="button"
                    aria-label={t.before(name)}
                    disabled={index === 0}
                    onClick={() => move(-1)}
                    className={tool}
                  >
                    <ArrowLeftIcon size={14} aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={t.after(name)}
                    disabled={index === shown.length - 1}
                    onClick={() => move(1)}
                    className={tool}
                  >
                    <ArrowRightIcon size={14} aria-hidden />
                  </button>
                  <select
                    aria-label={t.size(name)}
                    value={size ?? ""}
                    onChange={(event) => {
                      const next = imageSizes.find((one) => one === event.target.value) ?? null;
                      change((current) => chooseImageSize(current, id, next));
                    }}
                    className="rounded-wiki h-8 min-w-0 bg-black/60 px-1.5 text-xs font-bold text-white pointer-coarse:h-11"
                  >
                    <option value="" className="bg-wiki-panel text-wiki-text">
                      {t.small}
                    </option>
                    {imageSizes.map((one) => (
                      <option key={one} value={one} className="bg-wiki-panel text-wiki-text">
                        {t[one]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </Figure>
          );
        })}
      </div>
    </>
  );
}

function Figure({
  image,
  className,
  children,
}: {
  image: GalleryImage;
  className: string;
  children?: ReactNode;
}) {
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
      {children}
    </figure>
  );
}
