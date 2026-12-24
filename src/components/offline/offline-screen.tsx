"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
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
  sectionBytes,
  setOwn,
  setSection,
  stopVisits,
  syncOffline,
} from "@/lib/offline/sync";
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
type Busy = { key: string; done?: number };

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
  const sizes = useSectionSizes(account, worlds);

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

  const isOn = (id: string) => state.sections.some((one) => one.id === id);
  /** `saved`: lo que ya está guardado de eso mismo, que no vuelve a ocupar. */
  const tick = (section: SavedSection, on: boolean, need: Size, saved: Size) => {
    const pages = usage.pages + need.pages - saved.pages;
    const bytes = usage.text + (need.bytes ?? 0) - (saved.bytes ?? 0);
    if (on && (pages > MAX_COPIES || bytes > MAX_BYTES)) {
      setNotices((all) => ({ ...all, [section.id]: t.noRoom }));
      return;
    }
    void act(section.id, () =>
      setSection(account, section, on, (done) => setBusy({ key: section.id, done })),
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
  const saving = (key: string) => (busy?.key === key ? t.saving : (notices[key] ?? null));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-wiki-muted">{t.intro}</p>
      {directs && <p className="text-wiki-warning text-sm">{t.gmWarning}</p>}
      <div className="wiki-glass divide-wiki-line divide-y px-4">
        {kinds.map((kind) => (
          <Row key={kind} title={label[kind]} hint={hint[kind]} notice={saving(kind)}>
            <Switch
              label={label[kind]}
              on={state[kind]}
              disabled={locked}
              onToggle={() => {
                // Que el navegador no borre lo guardado cuando le falte lugar; si no quiere, funciona igual
                if (!state[kind]) void navigator.storage?.persist?.().catch(() => false);
                void act(kind, () => setOwn(account, kind, !state[kind]));
              }}
            />
          </Row>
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
        {worlds.map((world) => {
          const sizeOf = (sections: readonly Section[]) => total(sections, sizes);
          const whole = wholeId(world.id);
          const all = isOn(whole);
          const row = (id: string, title: string, need: Size, saved: Size = NONE) => {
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
                hint={`${t.pages(need.pages)} · ${included ? t.included : sizeText(need.bytes)}`}
                notice={downloading ?? saving(id)}
              >
                <Switch
                  label={title}
                  on={on}
                  disabled={locked || included}
                  onToggle={() => tick(section, !on, need, saved)}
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

const sizeText = (bytes: number | null | undefined) =>
  bytes === undefined ? t.measuring : bytes === null ? t.sizeUnknown : size(bytes);

/** Cuántas páginas y cuánto ocupa: `undefined`, todavía se calcula; null, no se pudo. */
type Size = { pages: number; bytes: number | null | undefined };
const NONE: Size = { pages: 0, bytes: 0 };

/** Lo de varias secciones junto. Ninguna página está en dos. */
const total = (sections: readonly Section[], sizes: Record<string, number | null>): Size =>
  sections.reduce<Size>((sum, one) => {
    const bytes = sizes[one.id];
    return {
      pages: sum.pages + one.pages,
      bytes: sum.bytes == null ? sum.bytes : bytes == null ? bytes : sum.bytes + bytes,
    };
  }, NONE);

/** Cuánto ocupa cada sección: se calcula después de mostrar la pantalla, de a una, porque el servidor las arma enteras. */
function useSectionSizes(account: string, worlds: World[]): Record<string, number | null> {
  const [sizes, setSizes] = useState<Record<string, number | null>>({});
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      for (const world of worlds) {
        for (const section of world.sections) {
          const bytes = await sectionBytes(account, {
            id: section.id,
            worldSlug: world.slug,
          }).catch(() => null);
          setSizes((all) => ({ ...all, [section.id]: bytes }));
        }
      }
    })();
  }, [account, worlds]);
  return sizes;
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
