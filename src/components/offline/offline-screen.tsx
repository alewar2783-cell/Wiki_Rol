"use client";

import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { offlineText as t } from "@/i18n/offline";
import {
  emptyState,
  MAX_BYTES,
  MAX_COPIES,
  MAX_IMAGE_BYTES,
  type OfflineState,
  type SavedSection,
} from "@/lib/offline/policy";
import {
  type OfflineUsage,
  readOffline,
  type Saved,
  type SectionWeight,
  sectionWeight,
  setImages,
  setOwn,
  setSection,
  sheetWeight,
  stopVisits,
  syncOffline,
} from "@/lib/offline/sync";
import { type ImageWeight, totalWeight } from "@/lib/offline/copy-images";
import { wholeId } from "@/lib/offline/wiki-sections";

type World = {
  id: string;
  name: string;
  slug: string;
  gm: boolean;
  sections: Section[];
};
type Section = { id: string; title: string | null; pages: number };
/** Lo que se está guardando, y el aviso que dejó cada cosa: por «sheet», «journal» o el id de la sección. */
type Busy = { key: string; done?: number; images?: [done: number, total: number] };
/** Las dos llaves «Con imágenes». */
type Part = "sheet" | "wiki";

const number = new Intl.NumberFormat("es");
const decimal = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });
const size = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${decimal.format(bytes / 1024 / 1024)} MB`
    : `${number.format(Math.ceil(bytes / 1024))} KB`;

const NOTICE: Record<Saved, string | null> = {
  ok: null,
  partial: t.partial,
  later: t.failed,
  gone: t.failed,
  stop: t.failed,
};

/** Elegir qué se guarda en este dispositivo (T6a): mi ficha, mi diario y la wiki por secciones. */
export function OfflineScreen({ account, worlds }: { account: string; worlds: World[] }) {
  const [saved, setSaved] = useState<{ state: OfflineState; usage: OfflineUsage } | null>(null);
  const [broken, setBroken] = useState(false);
  const [busy, setBusy] = useState<Busy | null>(null);
  const [notices, setNotices] = useState<Record<string, string | null>>({});
  const [updated, setUpdated] = useState(false);
  // Lo que se eligió antes de prender esa parte: todavía no hay nada guardado donde anotarlo
  const [early, setEarly] = useState<Partial<Record<Part, boolean>>>({});
  const { sizes, sheetImages } = useSizes(account, worlds);

  const reload = useCallback(
    () => readOffline(account).then(setSaved, () => setBroken(true)),
    [account],
  );
  useEffect(() => void reload(), [reload]);

  /** De a una cosa por vez: dos descargas juntas competirían por el mismo lugar. */
  const act = async (key: string, work: () => Promise<Saved | void>) => {
    setBusy({ key });
    setUpdated(false);
    let notice: string | null = null;
    try {
      notice = NOTICE[(await work()) ?? "ok"];
    } catch {
      notice = t.noStorage;
    }
    setNotices((all) => ({ ...all, [key]: notice }));
    await reload();
    setBusy(null);
  };

  if (broken) return <p role="alert">{t.noStorage}</p>;
  const state = saved?.state ?? emptyState(account);
  const usage = saved?.usage ?? { pages: 0, text: 0, images: 0 };
  const locked = saved === null || busy !== null;

  const saving = (key: string) =>
    busy?.key !== key
      ? (notices[key] ?? null)
      : busy.images
        ? t.downloadingImages(...busy.images)
        : t.saving;
  const partOn = { sheet: state.sheet, wiki: state.sections.length > 0 || state.visits };
  const withImages = {
    sheet: partOn.sheet ? state.sheetImages : (early.sheet ?? state.sheetImages),
    wiki: partOn.wiki ? state.wikiImages : (early.wiki ?? state.wikiImages),
  };
  const progress = (key: string) => ({
    onProgress: (done: number) => setBusy({ key, done }),
    onImages: (...images: [number, number]) => setBusy({ key, images }),
  });
  const toggleImages = (part: Part) => {
    const on = !withImages[part];
    const key = `${part}-images`;
    if (partOn[part]) void act(key, () => setImages(account, part, on, progress(key)));
    else setEarly((all) => ({ ...all, [part]: on }));
  };
  // Con nada elegido se muestra cuánto sería todo
  const chosen = worlds.flatMap((world) => {
    const all = state.sections.some((one) => one.id === wholeId(world.id));
    return world.sections.filter((one) => all || state.sections.some(({ id }) => id === one.id));
  });
  const wikiImages = total(
    chosen.length > 0 ? chosen : worlds.flatMap((world) => world.sections),
    sizes,
  ).images;
  const imagesHint = (part: Part) => {
    const images = part === "sheet" ? sheetImages : wikiImages;
    if (images === undefined) return t.measuring;
    if (images === null) return t.sizeUnknown;
    if (images.length === 0) return t.noImages;
    const count = new Set(images.map((one) => one.id)).size;
    const text = t.imagesCount(count, size(totalWeight(images)));
    return part === "wiki" && chosen.length === 0 ? t.imagesAll(text) : text;
  };
  const tooMany =
    withImages.wiki &&
    totalWeight([...(withImages.sheet ? (sheetImages ?? []) : []), ...(wikiImages ?? [])]) >
      MAX_IMAGE_BYTES;
  const imagesRow = (part: Part, of: string) => (
    <Row
      title={t.images}
      hint={imagesHint(part)}
      notice={
        saving(`${part}-images`) ??
        (part === "wiki" && tooMany ? t.imagesOver(size(MAX_IMAGE_BYTES)) : null)
      }
    >
      <Switch
        label={t.imagesOf(of)}
        on={withImages[part]}
        disabled={locked}
        onToggle={() => toggleImages(part)}
      />
    </Row>
  );
  const isOn = (id: string) => state.sections.some((one) => one.id === id);
  /** `had`: lo que ya está guardado de eso mismo, que no vuelve a ocupar. */
  const tick = (section: SavedSection, on: boolean, need: Size, had: Size) => {
    const pages = usage.pages + need.pages - had.pages;
    const bytes = usage.text + (need.bytes ?? 0) - (had.bytes ?? 0);
    if (on && (pages > MAX_COPIES || bytes > MAX_BYTES)) {
      setNotices((all) => ({ ...all, [section.id]: t.noRoom }));
      return;
    }
    void act(section.id, () =>
      setSection(account, section, on, { images: withImages.wiki, ...progress(section.id) }),
    );
  };
  const plays = worlds.some((world) => !world.gm);
  const directs = worlds.some((world) => world.gm);
  const label = {
    sheet: !directs ? t.sheet : plays ? t.bothSheets : t.gmSheets,
    journal: t.journal,
  };
  const hint = {
    sheet: !directs ? t.sheetHint : plays ? t.bothSheetsHint : t.gmSheetsHint,
    journal: t.journalHint,
  };
  // Un diario lo guarda su autor: quien solo dirige no tiene
  const kinds = plays || state.journal ? (["sheet", "journal"] as const) : (["sheet"] as const);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-wiki-muted">{t.intro}</p>
      {directs && <p className="text-wiki-warning text-sm">{t.gmWarning}</p>}
      <div className="wiki-glass divide-wiki-line divide-y px-4">
        {kinds.map((kind) => (
          <Fragment key={kind}>
            <Row title={label[kind]} hint={hint[kind]} notice={saving(kind)}>
              <Switch
                label={label[kind]}
                on={state[kind]}
                disabled={locked}
                onToggle={() => {
                  // Que el navegador no borre lo guardado cuando le falte lugar; si no quiere, funciona igual
                  if (!state[kind]) void navigator.storage?.persist?.().catch(() => false);
                  void act(kind, () =>
                    setOwn(account, kind, !state[kind], {
                      images: withImages.sheet,
                      ...progress(kind),
                    }),
                  );
                }}
              />
            </Row>
            {kind === "sheet" && imagesRow("sheet", label.sheet)}
          </Fragment>
        ))}
        {state.visits && (
          <Row title={t.visits} hint={t.visitsHint} notice={saving("visits")}>
            <Switch
              label={t.visits}
              on
              disabled={locked}
              onToggle={() => act("visits", () => stopVisits(account))}
            />
          </Row>
        )}
      </div>

      <section className="flex flex-col gap-2" aria-labelledby="offline-wiki">
        <h2 id="offline-wiki" className="font-display text-xl font-bold">
          {t.wiki}
        </h2>
        <p className="text-wiki-muted text-sm">{t.wikiHint}</p>
        {worlds.some((world) => world.sections.length > 0) && (
          <div className="wiki-glass px-4">{imagesRow("wiki", t.wiki)}</div>
        )}
        {worlds.map((world) => {
          const sizeOf = (sections: readonly Section[]) => total(sections, sizes);
          const whole = wholeId(world.id);
          const all = isOn(whole);
          const row = (id: string, title: string, need: Size, had: Size = NONE) => {
            const included = all && id !== whole;
            const on = all || isOn(id);
            const downloading =
              busy?.key === id && busy.done !== undefined
                ? t.downloading(busy.done, need.pages)
                : null;
            const section = { id, title, worldSlug: world.slug, worldName: world.name };
            return (
              <Row
                key={id}
                title={title}
                hint={`${t.pages(need.pages)} · ${included ? t.included : sizeText(need, withImages.wiki)}`}
                notice={downloading ?? saving(id)}
              >
                <Switch
                  label={title}
                  on={on}
                  disabled={locked || included}
                  onToggle={() => tick(section, !on, need, had)}
                />
              </Row>
            );
          };
          return (
            <div key={world.id} className="wiki-glass px-4 py-2">
              {worlds.length > 1 && <h3 className="pt-1 font-bold">{world.name}</h3>}
              {world.sections.length === 0 && !all && (
                <p className="text-wiki-muted py-2 text-sm">{t.noSections}</p>
              )}
              <div className="divide-wiki-line divide-y">
                {(world.sections.length > 1 || all) &&
                  row(
                    whole,
                    t.whole,
                    sizeOf(world.sections),
                    sizeOf(world.sections.filter((one) => isOn(one.id))),
                  )}
                {world.sections.map((one) => row(one.id, one.title ?? t.loose, sizeOf([one])))}
              </div>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-1 text-sm" aria-labelledby="offline-usage">
        <h2 id="offline-usage" className="font-bold">
          {t.usage}
        </h2>
        <p>{t.usagePages(number.format(usage.pages), number.format(MAX_COPIES))}</p>
        <p>{t.usageText(size(usage.text), size(MAX_BYTES))}</p>
        <p>{t.usageImages(size(usage.images), size(MAX_IMAGE_BYTES))}</p>
        {state.partial && <p className="text-wiki-warning">{t.partial}</p>}
        {state.imagesLeft && <p className="text-wiki-warning">{t.imagesLeft}</p>}
        <p className="text-wiki-muted">{t.expires}</p>
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            className="btn"
            disabled={locked}
            onClick={() =>
              act("update", async () => {
                const complete = await syncOffline(true);
                setUpdated(complete);
                return complete ? "ok" : "later";
              })
            }
          >
            {busy?.key === "update" ? t.updating : t.update}
          </button>
          <span role="status">{updated ? t.updated : (notices.update ?? "")}</span>
        </div>
      </section>
    </div>
  );
}

const sizeText = ({ bytes, images }: Size, withImages: boolean) => {
  if (bytes === undefined) return t.measuring;
  if (bytes === null) return t.sizeUnknown;
  const extra = withImages ? totalWeight(images ?? []) : 0;
  return extra > 0 ? `${size(bytes)} · ${t.imagesSize(size(extra))}` : size(bytes);
};

type Sizes = Record<string, SectionWeight | null>;
/** Cuántas páginas y cuánto ocupan: `undefined`, todavía se calcula; null, no se pudo. */
type Size = {
  pages: number;
  bytes: number | null | undefined;
  images: ImageWeight[] | null | undefined;
};
const NONE: Size = { pages: 0, bytes: 0, images: [] };

/** Lo de varias secciones junto. Ninguna página está en dos; una imagen puede estar en varias. */
function total(sections: readonly Section[], sizes: Sizes): Size {
  const pages = sections.reduce((sum, one) => sum + one.pages, 0);
  const weights = sections.map((one) => sizes[one.id]);
  if (weights.includes(null)) return { pages, bytes: null, images: null };
  if (weights.includes(undefined)) return { pages, bytes: undefined, images: undefined };
  const known = weights.flatMap((one) => one ?? []);
  return {
    pages,
    bytes: known.reduce((sum, one) => sum + one.bytes, 0),
    images: known.flatMap((one) => one.images),
  };
}

/** Cuánto ocupa cada cosa: se calcula después de mostrar la pantalla, de a una, porque el servidor las arma enteras. */
function useSizes(account: string, worlds: World[]) {
  const [sizes, setSizes] = useState<Sizes>({});
  const [sheetImages, setSheetImages] = useState<ImageWeight[] | null>();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      setSheetImages(await sheetWeight(account).catch(() => null));
      for (const world of worlds) {
        for (const section of world.sections) {
          const weight = await sectionWeight(account, {
            id: section.id,
            worldSlug: world.slug,
          }).catch(() => null);
          setSizes((all) => ({ ...all, [section.id]: weight }));
        }
      }
    })();
  }, [account, worlds]);
  return { sizes, sheetImages };
}

function Row({
  title,
  hint,
  notice,
  children,
}: {
  title: string;
  hint: string;
  notice: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center gap-3 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="text-wiki-muted block text-sm">{hint}</span>
        <span role="status" className="text-wiki-warning block text-sm empty:hidden">
          {notice}
        </span>
      </span>
      {children}
    </div>
  );
}

function Switch({
  label,
  on,
  disabled,
  onToggle,
}: {
  label: string;
  on: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className="bg-wiki-control aria-checked:bg-wiki-accent relative h-6 w-10 shrink-0 rounded-full transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform aria-checked:after:translate-x-4 max-md:my-2.5 disabled:opacity-60"
    />
  );
}
