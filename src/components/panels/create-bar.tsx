"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { CalendarBlankIcon } from "@/components/icons/calendar-blank";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { CardsIcon } from "@/components/icons/cards";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { FileTextIcon } from "@/components/icons/file-text";
import { GearSixIcon } from "@/components/icons/gear-six";
import type { IconComponent } from "@/components/icons/icon";
import { LightbulbIcon } from "@/components/icons/lightbulb";
import { MapPinIcon } from "@/components/icons/map-pin";
import { MapTrifoldIcon } from "@/components/icons/map-trifold";
import { PackageIcon } from "@/components/icons/package";
import { CatIcon } from "@/components/icons/cat";
import { SquaresFourIcon } from "@/components/icons/squares-four";
import { TreeStructureIcon } from "@/components/icons/tree-structure";
import { UserIcon } from "@/components/icons/user";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { NewMapForm } from "@/components/maps/new-map-form";
import { CreatePageForm } from "@/components/pages/create-page-form";
import { MenuLabel, MenuOption, MenuSeparator } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import type { BoardTemplate } from "@/lib/boards/types";
import {
  type CardChoice,
  type CardTypeId,
  cardChoices,
  type TemplateRef,
} from "@/lib/panels/card-types";
import { createBoard } from "@/server/actions/boards";
import { loadCalendarOptions, saveTimeline } from "@/server/actions/timelines";
import { TreePreview, TreeTemplatePicker } from "./tree-template-picker";
import { useWorkspace } from "./workspace";

const text = es.panels.create;

type Kind = "card" | "map" | "board" | "timeline" | "tree";
const TOOLS: [Kind, IconComponent][] = [
  ["card", CardsIcon],
  ["map", MapTrifoldIcon],
  ["board", SquaresFourIcon],
  ["timeline", ClockCounterClockwiseIcon],
  ["tree", TreeStructureIcon],
];

const TYPE_ICONS: Record<CardTypeId, IconComponent> = {
  character: UserIcon,
  place: MapPinIcon,
  item: PackageIcon,
  knowledge: LightbulbIcon,
  mechanic: GearSixIcon,
  creature: CatIcon,
  event: CalendarBlankIcon,
  faction: UsersThreeIcon,
};

const field =
  "border-wiki-border bg-wiki-bg rounded-wiki placeholder:text-wiki-muted min-h-11 w-full border px-2.5 md:min-h-9";

type Props = { worldId: string; worldSlug: string; templates: TemplateRef[] };

/** La barra de abajo de la lista: cada botón crea algo, con un mini menú que pide solo lo necesario (mockup v3b y v3c). */
export function CreateBar({ worldId, worldSlug, templates }: Props) {
  const { setSheet } = useWorkspace();
  const router = useRouter();
  const pathname = usePathname();
  // Se guarda dónde se abrió: al llegar a lo recién creado (otra dirección) el menú ya no se dibuja
  const [opened, setOpened] = useState<{ kind: Kind; at: string } | null>(null);
  const kind = opened?.at === pathname ? opened.kind : null;
  const root = useRef<HTMLDivElement>(null);
  const close = () => setOpened(null);

  // Al llegar a lo recién creado se cierra el menú y, en el celular, la lista: si no, taparía la página nueva
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = opened !== null;
  }, [opened]);
  useEffect(
    () => () => {
      if (!isOpen.current) return;
      setOpened(null);
      setSheet(null);
    },
    [pathname, setSheet],
  );

  useEffect(() => {
    if (!kind) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpened(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpened(null);
      root.current?.querySelector<HTMLElement>(`[data-create="${kind}"]`)?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [kind]);

  const go = (path: string) => {
    close();
    setSheet(null);
    router.push(`/w/${worldSlug}/${path}`);
  };

  return (
    <div ref={root} className="border-wiki-border/70 relative shrink-0 border-t">
      <div role="toolbar" aria-label={es.panels.createBar} className="flex gap-0.5 px-1.5 py-1">
        {TOOLS.map(([one, Icon]) => (
          <button
            key={one}
            type="button"
            data-create={one}
            aria-label={text[one]}
            title={text[one]}
            aria-haspopup="dialog"
            aria-expanded={kind === one}
            onClick={() => setOpened(kind === one ? null : { kind: one, at: pathname })}
            className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text aria-expanded:bg-wiki-selected aria-expanded:text-wiki-text rounded-wiki grid size-11 place-items-center md:size-8"
          >
            <Icon size={18} />
          </button>
        ))}
      </div>
      {kind && (
        <div
          role="dialog"
          aria-label={text[kind]}
          className={`wiki-float backdrop-blur-md absolute bottom-[calc(100%+6px)] left-1.5 z-50 max-h-[min(36rem,70dvh)] max-w-[calc(100vw-0.75rem)] overflow-y-auto p-2 text-[15px] ${
            kind === "tree" ? "w-[25rem] md:w-[40rem]" : "w-[22.5rem]"
          }`}
        >
          {kind === "card" && (
            <NewCard
              worldId={worldId}
              worldSlug={worldSlug}
              templates={templates}
              onClose={close}
            />
          )}
          {kind === "map" && <NewMapForm worldId={worldId} worldSlug={worldSlug} bare />}
          {kind === "board" && <NewBoard worldSlug={worldSlug} go={go} onClose={close} />}
          {kind === "timeline" && <NewTimeline worldSlug={worldSlug} go={go} onClose={close} />}
          {kind === "tree" && <NewTree worldSlug={worldSlug} go={go} onClose={close} />}
        </div>
      )}
    </div>
  );
}

function NewCard({
  worldId,
  worldSlug,
  templates,
  onClose,
}: Props & {
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  /** undefined: todavía eligiendo. null: sin tipo. */
  const [chosen, setChosen] = useState<CardChoice | null | undefined>(undefined);

  if (chosen !== undefined) {
    return (
      <>
        <div className="mb-1 flex items-center gap-1">
          <button
            type="button"
            aria-label={text.back}
            title={text.back}
            onClick={() => setChosen(undefined)}
            className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki grid size-11 place-items-center md:size-8"
          >
            <CaretLeftIcon size={16} />
          </button>
          <h2 className="font-semibold">
            {chosen ? text.newCard(chosen.name) : text.newBlankCard}
          </h2>
        </div>
        {chosen && !chosen.templateId && (
          <p className="text-wiki-muted px-2 pb-1 text-[12.5px]">{text.noTemplate(chosen.name)}</p>
        )}
        <CreatePageForm
          worldId={worldId}
          worldSlug={worldSlug}
          label={es.pages.newPage}
          templates={templates}
          startAs="page"
          initialTemplateId={chosen?.templateId}
          onClose={onClose}
        />
      </>
    );
  }

  const choices = cardChoices(templates, query);
  return (
    <>
      <input
        value={query}
        autoFocus
        onChange={(event) => setQuery(event.target.value)}
        placeholder={text.searchTypes}
        aria-label={text.searchTypes}
        className={field}
      />
      <MenuLabel>{text.chooseType}</MenuLabel>
      {choices.length === 0 && <p className="text-wiki-muted px-2.5 py-2">{text.noTypes}</p>}
      <div className="grid grid-cols-2 gap-x-1">
        {choices.map((choice) => (
          <MenuOption
            key={choice.key}
            icon={choice.type ? TYPE_ICONS[choice.type] : FileTextIcon}
            onClick={() => setChosen(choice)}
          >
            {choice.name}
          </MenuOption>
        ))}
      </div>
      <MenuSeparator />
      <MenuOption onClick={() => setChosen(null)}>{text.withoutType}</MenuOption>
    </>
  );
}

type FormProps = { worldSlug: string; go: (path: string) => void; onClose: () => void };
type Result = { ok: true; id?: string } | { ok: false; error: string };

/** Enviar, esperar y mostrar el error: lo mismo para lienzo, árbol y línea. */
function useCreate(onCreated: (id: string) => void) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const submit = (create: () => Promise<Result>) => (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await create();
      if (!result.ok) return setError(result.error);
      if (result.id) onCreated(result.id);
    });
  };
  return { error, busy, submit };
}

function Shell({
  title,
  icon: Icon,
  name,
  busy,
  error,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  icon: IconComponent;
  name: { label: string; value: string; set: (value: string) => void; max: number };
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  children?: ReactNode;
}) {
  return (
    <form onSubmit={onSubmit} className="flex min-w-0 flex-col gap-2.5 p-1">
      <h2 className="flex items-center gap-2 font-semibold">
        <Icon size={18} className="text-wiki-muted" /> {title}
      </h2>
      <input
        value={name.value}
        autoFocus
        required
        maxLength={name.max}
        disabled={busy}
        onChange={(event) => name.set(event.target.value)}
        placeholder={name.label}
        aria-label={name.label}
        className={field}
      />
      {children}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn">
          {text.cancel}
        </button>
        <button type="submit" disabled={busy || !name.value.trim()} className="btn btn-primary">
          {busy ? text.creating : text.submit}
        </button>
      </div>
    </form>
  );
}

function NewBoard({ worldSlug, go, onClose }: FormProps) {
  const [name, setName] = useState("");
  const { error, busy, submit } = useCreate((id) => go(`tableros/${id}`));
  return (
    <Shell
      title={text.newBoard}
      icon={SquaresFourIcon}
      name={{ label: text.boardName, value: name, set: setName, max: 120 }}
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={submit(() => createBoard(worldSlug, { kind: "canvas", name, template: "blank" }))}
    />
  );
}

function NewTree({ worldSlug, go, onClose }: FormProps) {
  const [name, setName] = useState("");
  const [template, setTemplate] = useState<BoardTemplate>("family");
  const { error, busy, submit } = useCreate((id) => go(`tableros/${id}`));
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Shell
        title={text.tree}
        icon={TreeStructureIcon}
        name={{ label: text.treeName, value: name, set: setName, max: 120 }}
        busy={busy}
        error={error}
        onClose={onClose}
        onSubmit={submit(() => createBoard(worldSlug, { kind: "tree", name, template }))}
      >
        <TreeTemplatePicker value={template} onChange={setTemplate} />
      </Shell>
      <TreePreview template={template} />
    </div>
  );
}

function NewTimeline({ worldSlug, go, onClose }: FormProps) {
  const [name, setName] = useState("");
  const [loaded, setLoaded] = useState<Awaited<ReturnType<typeof loadCalendarOptions>> | null>(
    null,
  );
  const [chosen, setChosen] = useState("");
  const { error, busy, submit } = useCreate((id) => go(`linea?linea=${id}`));

  useEffect(() => {
    let alive = true;
    loadCalendarOptions(worldSlug)
      .catch(() => ({ ok: false as const, error: es.timeline.screen.loadError }))
      .then((result) => {
        if (alive) setLoaded(result);
      });
    return () => {
      alive = false;
    };
  }, [worldSlug]);

  if (!loaded) {
    return (
      <p role="status" className="text-wiki-muted p-2">
        {es.panel.loading}
      </p>
    );
  }
  if (!loaded.ok) {
    return (
      <p role="alert" className="text-wiki-danger p-2 text-sm">
        {loaded.error}
      </p>
    );
  }
  // Una línea se mide con un calendario: sin ninguno, primero hay que crearlo
  const first = loaded.calendars[0];
  if (!first) {
    return (
      <Link
        href={`/w/${worldSlug}/ajustes/calendarios`}
        className="text-wiki-link block p-2 hover:underline"
      >
        {es.timeline.screen.needCalendar}
      </Link>
    );
  }
  const calendarId = chosen || first.id;
  return (
    <Shell
      title={es.timeline.edit.newTimeline}
      icon={ClockCounterClockwiseIcon}
      name={{ label: text.timelineName, value: name, set: setName, max: 80 }}
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={submit(() =>
        saveTimeline({
          worldSlug,
          id: null,
          calendarId,
          name,
          description: "",
          visibility: "all",
          visibleTo: [],
        }),
      )}
    >
      <label className="flex flex-col gap-1">
        <span className="text-wiki-muted text-[12.5px] font-semibold">
          {es.timeline.edit.calendar}
        </span>
        <select
          value={calendarId}
          disabled={busy}
          onChange={(event) => setChosen(event.target.value)}
          className={field}
        >
          {loaded.calendars.map((calendar) => (
            <option key={calendar.id} value={calendar.id}>
              {calendar.name}
            </option>
          ))}
        </select>
      </label>
    </Shell>
  );
}
