"use client";

import { CaretRightIcon } from "@/components/icons/caret-right";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { FilmSlateIcon } from "@/components/icons/film-slate";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { SidebarSimpleIcon } from "@/components/icons/sidebar-simple";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { Shortcuts, ShortcutStrip } from "@/components/panels/shortcuts";
import { useWorkspace } from "@/components/panels/workspace";
import { Die, SHAPED_DICE, type ShapedDie } from "@/components/shell/die";
import { IconButton } from "@/components/shell/ui";
import { es } from "@/i18n/es";
import { isSheet } from "@/lib/panels/sections";
import { type Pool, poolFormula, withModifier } from "@/lib/dice/pool";
import { groupBySession, type RollEntry, type SessionRef, sessionName } from "@/lib/dice/log";
import {
  defaultVisibility,
  type Modifier,
  quickDice,
  type RollVisibility,
} from "@/lib/dice/roll-input";
import { ROLLS_EVENT } from "@/lib/offline/policy";
import { getRealtimeClient } from "@/lib/supabase-browser";
import { ConfirmButton, SessionControls } from "@/components/sessions/session-controls";
import { fetchRollLog, type RolledResult, rollDice } from "@/server/actions/dice";
import { clearRollLog } from "@/server/actions/sessions";
import { DiceFaces, RollItem } from "./roll-item";

// La columna derecha: los dados de la mesa (F5.3) y los accesos de cada uno. En el celular es una hoja que sube desde abajo.
// Se eligen los dados, el modificador, la ventaja y quién la ve, y se tira (mockup v3); lo demás de DICE-04 va en «Más opciones».
// El registro de la partida se actualiza solo cuando alguien tira (LOG-01, tiempo real), va agrupado por sesión y se pide por
// páginas; el GM inicia y termina la sesión y puede borrar tiradas (LOG-05, SES-01).
// Los botones de tirada del texto ([Ataque: 1d20 + @fuerza], DICE-03) se escuchan desde aquí: clic = tirar; clic derecho o
// mantener pulsado = abrir los modificadores con esa tirada.

type Pending = { formula: string; label: string; sourcePageId?: string };

/** Lo que elige el micro-panel; se vacía después de cada tirada (no cambia la fórmula). */
type Extras = {
  add: string;
  addLabel: string;
  times: number;
  timesLabel: string;
  advantage: "none" | "adv" | "dis";
  extraDice: number;
  repeat: number;
};
const noExtras: Extras = {
  add: "",
  addLabel: "",
  times: 1,
  timesLabel: "",
  advantage: "none",
  extraDice: 1,
  repeat: 1,
};

function modifiersOf(extras: Extras): Modifier[] {
  const list: Modifier[] = [];
  if (extras.advantage !== "none") list.push({ op: extras.advantage, value: extras.extraDice });
  const add = Number(extras.add);
  if (extras.add.trim() && Number.isInteger(add) && add !== 0) {
    list.push({ op: "+", value: add, ...(extras.addLabel ? { label: extras.addLabel } : {}) });
  }
  if (extras.times > 1) {
    list.push({
      op: "*",
      value: extras.times,
      ...(extras.timesLabel ? { label: extras.timesLabel } : {}),
    });
  }
  return list;
}

/** La página abierta (para leer las variables del botón que se pulsó). */
const pageIdOf = (element: Element) =>
  element.closest<HTMLElement>("[data-page-id]")?.dataset.pageId;

const onMedia = (query: string) => (onChange: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
const WIDE = "(min-width: 1180px)";
const PHONE = "(max-width: 767.98px)";
const onWide = onMedia(WIDE);
const onPhone = onMedia(PHONE);

const FIRST_POOL: Pool = { 20: 1 };

// Las piezas de la bandeja (mockup v3): selector, tecla de dado, paso del modificador y campo
const segments =
  "border-wiki-glass-line flex gap-0.5 rounded-[var(--wiki-radius)] border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] p-[3px]";
const segment =
  "text-wiki-muted hover:text-wiki-text flex h-[26px] min-w-[30px] items-center justify-center rounded-[calc(var(--wiki-radius)-3px)] px-2.5 text-[12.5px] font-bold max-md:h-11";
const key =
  "bg-wiki-control hover:bg-wiki-hover text-wiki-soft hover:text-wiki-text relative flex h-[52px] flex-col items-center justify-center gap-px rounded-[10px] border text-[12.5px] leading-tight font-bold tabular-nums";
const step =
  "border-wiki-glass-line bg-wiki-control hover:bg-wiki-hover grid size-[26px] place-items-center rounded-lg border max-md:size-11";
const field = "flex flex-col gap-1.5 text-[12.5px] font-semibold";
const control =
  "border-wiki-glass-line bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] h-9 w-full min-w-0 rounded-[var(--wiki-radius)] border px-3 text-[15px] font-normal max-md:h-11 max-md:text-base";
const resultBox =
  "border-wiki-glass-line flex min-h-[84px] items-center gap-3 rounded-xl border bg-[color-mix(in_srgb,var(--wiki-bg)_40%,transparent)] p-3";

export function Dock({
  worldSlug,
  isGm,
  playthroughId,
  rollingAs,
  blockedReason,
}: {
  worldSlug: string;
  isGm: boolean;
  /** La partida cuyo registro se escucha en tiempo real (null: no hay ninguna elegida). */
  playthroughId: string | null;
  /** "Lyra · Los Lobos" o "GM en Los Lobos". */
  rollingAs: string | null;
  /** Por qué no se puede tirar ahora (sin partida, "Ver como…"), o null. */
  blockedReason: string | null;
}) {
  const { state, update, sheet, setSheet, main } = useWorkspace();
  const onSheet = isSheet(worldSlug, main);
  const docked = onSheet ? state.sheetDock : state.dock;
  const wide = useSyncExternalStore(
    onWide,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
  const phone = useSyncExternalStore(
    onPhone,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
  /** La bandeja está a la vista. */
  const open = state.dockTab === "dice" && (phone ? sheet === "dock" : (docked ?? wide));
  /**
   * Las tiradas del GM nacen secretas. Lo que elija vale mientras la bandeja está a la vista: al cerrarla vuelve a secreta,
   * para que un botón de tirada del texto nunca muestre un resultado sin que la casilla esté a la vista.
   */
  const [visibility, setVisibility] = useState<RollVisibility>(defaultVisibility(isGm));
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open && isGm) setVisibility(defaultVisibility(true));
  }
  const [pool, setPool] = useState<Pool>(FIRST_POOL);
  const [modifier, setModifier] = useState(0);
  const [formula, setFormula] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [extras, setExtras] = useState<Extras>(noExtras);
  const [entries, setEntries] = useState<RollEntry[]>([]);
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, startLoadingMore] = useTransition();
  /** La partida del registro y su sesión en curso (las dice el servidor). */
  const [session, setSession] = useState<{
    playthroughId: string | null;
    active: SessionRef | null;
    /** Ya llegó del servidor (hasta entonces no se dice nada de la sesión). */
    loaded: boolean;
  }>({ playthroughId: null, active: null, loaded: false });
  /** El nombre que se le pone a la próxima tirada de la bandeja. */
  const [rollName, setRollName] = useState("");
  const [last, setLast] = useState<{ label: string; rolls: RolledResult[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rolling, startRolling] = useTransition();
  /** El aviso de tiradas nuevas está conectado (tiempo real). */
  const [live, setLive] = useState(false);
  const openRef = useRef(open);
  const reload = useCallback(async () => {
    const log = await fetchRollLog(worldSlug);
    setEntries(log.entries);
    setPortraits(log.portraits);
    setHasMore(log.hasMore);
    setSession({ playthroughId: log.playthroughId, active: log.activeSession, loaded: true });
  }, [worldSlug]);

  // "Ver tiradas anteriores": la página siguiente, desde la más antigua que ya se ve
  const loadMore = () =>
    startLoadingMore(async () => {
      const oldest = entries.at(-1);
      if (!oldest) return;
      const log = await fetchRollLog(worldSlug, oldest.createdAt);
      setEntries((current) => [...current, ...log.entries]);
      setPortraits((current) => ({ ...current, ...log.portraits }));
      setHasMore(log.hasMore);
    });

  const clear = (what: "all" | string | null) => {
    if (!session.playthroughId) return;
    const playthroughId = session.playthroughId;
    startRolling(async () => {
      const outcome = await clearRollLog({ worldSlug, playthroughId, what });
      if (!outcome.ok) setError(outcome.error);
      await reload();
    });
  };
  // El GM gestiona la sesión y el registro de su partida en curso (no en "Ver como…")
  const manages = isGm && !blockedReason && !!session.playthroughId;

  const show = useCallback(() => {
    update((before) => ({
      ...before,
      dockTab: "dice",
      ...(onSheet ? { sheetDock: true } : { dock: true }),
    }));
    if (window.matchMedia(PHONE).matches) setSheet("dock");
  }, [onSheet, setSheet, update]);
  // El registro se pide al abrir, y cada vez que llega un aviso de tirada nueva de la partida
  useEffect(() => {
    openRef.current = open;
    if (!open) return;
    const timer = window.setTimeout(() => void reload(), 0);
    // Llegaron las que tiró sin conexión: por una privada no hay aviso en tiempo real (T6d)
    window.addEventListener(ROLLS_EVENT, reload);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(ROLLS_EVENT, reload);
    };
  }, [open, reload]);
  useEffect(() => {
    if (!playthroughId) return;
    let stop = false;
    let unsubscribe = () => {};
    void getRealtimeClient().then((supabase) => {
      if (stop) return;
      const channel = supabase
        .channel(`rolls:${playthroughId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "roll_events",
            filter: `playthrough_id=eq.${playthroughId}`,
          },
          () => {
            if (openRef.current) void reload();
          },
        )
        // "En directo" solo cuando la base de datos confirma la suscripción (no basta con que el
        // canal se conecte: si la rechaza, el canal sigue abierto pero no llega ningún aviso)
        .on("system", {}, (message: { extension?: string; status?: string }) => {
          if (message.extension === "postgres_changes") setLive(message.status === "ok");
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED") setLive(false);
        });
      unsubscribe = () => void supabase.removeChannel(channel);
    });
    return () => {
      stop = true;
      setLive(false);
      unsubscribe();
    };
  }, [playthroughId, reload]);

  const roll = useCallback(
    (what: Pending, chosen: Extras, plus = 0) => {
      setError(null);
      startRolling(async () => {
        const outcome = await rollDice({
          worldSlug,
          formula: what.formula,
          label: what.label || undefined,
          sourcePageId: what.sourcePageId,
          // El modificador de la bandeja: con una tirada del texto no se puede escribir en su fórmula, va aparte
          modifiers: [...(plus ? [{ op: "+" as const, value: plus }] : []), ...modifiersOf(chosen)],
          visibility,
          repeat: chosen.repeat,
        });
        show();
        if (!outcome.ok) {
          setError(outcome.error);
          return;
        }
        setLast({ label: what.label || what.formula, rolls: outcome.rolls });
        setExtras(noExtras);
        setRollName("");
        await reload();
      });
    },
    [reload, show, visibility, worldSlug],
  );

  // Botones de tirada del texto: clic = tirar ya; clic derecho / mantener = modificadores
  useEffect(() => {
    const buttonOf = (event: Event) =>
      (event.target as Element | null)?.closest<HTMLElement>("button[data-dice-formula]");
    const read = (button: HTMLElement): Pending => ({
      formula: button.dataset.diceFormula ?? "",
      label: button.dataset.diceLabel ?? "",
      sourcePageId: pageIdOf(button),
    });
    const onClick = (event: MouseEvent) => {
      const button = buttonOf(event);
      if (!button) return;
      event.preventDefault();
      // El panel ya explica por qué no se puede tirar
      if (blockedReason) {
        show();
        return;
      }
      roll(read(button), noExtras);
    };
    const onContextMenu = (event: MouseEvent) => {
      const button = buttonOf(event);
      if (!button) return;
      event.preventDefault();
      setPending(read(button));
      setModifier(0); // el que quedó de la bandeja no es de esta tirada
      setError(null);
      show();
    };
    document.addEventListener("click", onClick);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, [blockedReason, roll, show]);

  const typed = formula.trim();
  /** Lo que se va a tirar: la fórmula escrita gana sobre los dados elegidos. */
  const chosen = typed ? withModifier(typed, modifier) : poolFormula(pool, modifier);
  const addDie = (sides: number) => {
    setPending(null);
    setFormula("");
    // El d20 del principio es solo un punto de partida: si el primer dado que se elige es otro, lo reemplaza
    setPool((current) =>
      current === FIRST_POOL && sides !== 20
        ? { [sides]: 1 }
        : { ...current, [sides]: Math.min(20, (current[sides] ?? 0) + 1) },
    );
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (rolling || blockedReason) return;
    if (pending) roll(pending, extras, modifier);
    else if (chosen) roll({ formula: chosen, label: rollName.trim() }, extras);
  };

  const shown = docked === null ? "md:hidden wide:flex" : docked ? "md:flex" : "md:hidden";
  const strip = docked === null ? "md:flex wide:hidden" : docked ? "md:hidden" : "md:flex";
  const toggle = (dock: boolean) =>
    update((before) => (onSheet ? { ...before, sheetDock: dock } : { ...before, dock }));
  const tab = (id: "dice" | "shortcuts", label: string) => (
    <button
      type="button"
      aria-pressed={state.dockTab === id}
      onClick={() => update((before) => ({ ...before, dockTab: id }))}
      className={`${segment} aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text max-md:flex-1`}
    >
      {label}
    </button>
  );
  const visibilities: RollVisibility[] = isGm ? ["all", "gm"] : ["all", "private"];

  return (
    <>
      {sheet === "dock" && (
        <div
          aria-hidden
          onClick={() => setSheet(null)}
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
        />
      )}
      <aside
        aria-label={es.dice.title}
        data-mobile-sheet="dock"
        tabIndex={-1}
        className={`outline-none border-wiki-glass-line md:bg-wiki-glass bg-wiki-canvas min-h-0 flex-col md:relative md:z-10 md:w-74 md:shrink-0 md:rounded-[var(--wiki-radius-panel)] md:border ${shown} ${
          sheet === "dock"
            ? "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:flex max-md:h-[80dvh] max-md:rounded-t-2xl"
            : "max-md:hidden"
        }`}
      >
        <span
          aria-hidden
          className="bg-wiki-glass-line-strong mx-auto mt-2 h-1 w-10 shrink-0 rounded-full md:hidden"
        />
        <header className="border-wiki-line flex shrink-0 items-center gap-1.5 border-b py-2 pr-1.5 pl-2">
          <div className={`${segments} max-md:flex-1`}>
            {tab("dice", es.dice.title)}
            {tab("shortcuts", es.panels.shortcuts)}
          </div>
          <span className="flex-1 max-md:hidden" />
          <IconButton
            icon={SidebarSimpleIcon}
            label={es.panels.collapseDock}
            small
            className="-scale-x-100 max-md:hidden"
            onClick={() => toggle(false)}
          />
          <IconButton
            icon={XIcon}
            label={es.dice.close}
            small
            className="size-11! md:hidden"
            onClick={() => setSheet(null)}
          />
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain p-2.5 pb-4 text-[15px]">
          {state.dockTab === "shortcuts" ? (
            <Shortcuts />
          ) : (
            <>
              {error ? (
                <p role="alert" className={`${resultBox} text-wiki-danger text-sm`}>
                  {error}
                </p>
              ) : (
                <LastRoll last={last} idle={rollingAs ? `${rollingAs}.` : es.dice.pickDice} />
              )}

              <form onSubmit={submit} className="flex flex-col gap-2.5">
                {pending ? (
                  <div className="border-wiki-accent bg-wiki-control flex items-center gap-2 rounded-[10px] border px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="text-wiki-muted block text-xs">{es.dice.fromButton}</span>
                      <strong>{pending.label}</strong>{" "}
                      <code className="text-wiki-muted break-words">{pending.formula}</code>
                    </span>
                    <button
                      type="button"
                      onClick={() => setPending(null)}
                      className="btn btn-sm btn-quiet"
                    >
                      {es.dice.clearButton}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-[5px]">
                    {SHAPED_DICE.map((sides) => (
                      <DieButton
                        key={sides}
                        sides={sides}
                        count={typed ? 0 : (pool[sides] ?? 0)}
                        onAdd={() => addDie(sides)}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setPool({});
                        setFormula("");
                        setModifier(0);
                      }}
                      className={`${key} border-wiki-glass-line`}
                    >
                      <span className="grid h-[26px] place-items-center">
                        <TrashIcon size={18} />
                      </span>
                      {es.dice.empty}
                    </button>
                  </div>
                )}

                <div role="group" aria-label={es.dice.modifier} className="flex items-center">
                  <span className="t-label flex-1">{es.dice.modifier}</span>
                  <button
                    type="button"
                    aria-label={es.dice.minusOne}
                    title={es.dice.minusOne}
                    onClick={() => setModifier((current) => Math.max(-99, current - 1))}
                    className={step}
                  >
                    <MinusIcon size={13} />
                  </button>
                  <b
                    aria-live="polite"
                    title={es.dice.modifierValue(modifier)}
                    className="min-w-[4.125rem] text-center text-sm font-bold tabular-nums"
                  >
                    {modifier > 0 ? `+${modifier}` : modifier}
                  </b>
                  <button
                    type="button"
                    aria-label={es.dice.plusOne}
                    title={es.dice.plusOne}
                    onClick={() => setModifier((current) => Math.min(99, current + 1))}
                    className={step}
                  >
                    <PlusIcon size={13} />
                  </button>
                </div>

                <fieldset className={segments}>
                  <legend className="sr-only">{es.dice.advantage}</legend>
                  {(["dis", "none", "adv"] as const).map((mode) => (
                    <label
                      key={mode}
                      className={`${segment} has-checked:bg-wiki-selected has-checked:text-wiki-text has-focus-visible:outline-wiki-focus relative flex-1 cursor-pointer has-focus-visible:outline-2`}
                    >
                      <input
                        type="radio"
                        name="advantage"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        checked={extras.advantage === mode}
                        onChange={() => setExtras({ ...extras, advantage: mode })}
                      />
                      {mode === "none"
                        ? es.dice.normal
                        : mode === "adv"
                          ? es.dice.advantage
                          : es.dice.disadvantage}
                    </label>
                  ))}
                </fieldset>

                {!pending && (
                  <label className={field}>
                    {es.dice.formula}
                    <input
                      aria-label={es.dice.formulaLabel}
                      value={formula}
                      onChange={(event) => setFormula(event.target.value)}
                      placeholder={es.dice.formulaPlaceholder}
                      className={control}
                      spellCheck={false}
                      autoComplete="off"
                    />
                  </label>
                )}
                {!pending && (
                  <label className={field}>
                    {es.dice.rollName}
                    <input
                      aria-label={es.dice.rollNameLabel}
                      value={rollName}
                      onChange={(event) => setRollName(event.target.value)}
                      placeholder={es.dice.rollNamePlaceholder}
                      maxLength={100}
                      className={control}
                      autoComplete="off"
                    />
                  </label>
                )}
                {/* Un jugador, como mucho en privado con el GM (D-03, D-04); para el GM, privada y secreta son lo mismo */}
                <label className={field}>
                  {es.dice.visibility}
                  <select
                    value={visibility}
                    onChange={(event) => setVisibility(event.target.value as RollVisibility)}
                    className={control}
                  >
                    {visibilities.map((one) => (
                      <option key={one} value={one}>
                        {es.dice.visibilities[one]}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="submit"
                  aria-label={
                    rolling ? undefined : `${es.dice.roll} ${pending ? "" : chosen}`.trim()
                  }
                  title={pending ? undefined : chosen || undefined}
                  disabled={rolling || !!blockedReason || (!pending && !chosen)}
                  className="btn btn-primary w-full max-md:h-11"
                >
                  <DiceFiveIcon size={18} />
                  {rolling ? es.dice.rolling : es.dice.roll}
                </button>
                {blockedReason && <p className="text-wiki-warning text-sm">{blockedReason}</p>}

                <details
                  // Con clic derecho en un botón de tirada, los modificadores salen ya abiertos
                  key={pending ? `button:${pending.formula}` : "tray"}
                  open={!!pending}
                  className="group"
                >
                  <summary className="text-wiki-muted hover:text-wiki-text flex min-h-7 cursor-pointer list-none items-center gap-1.5 text-[12.5px] font-semibold max-md:min-h-11">
                    <CaretRightIcon size={12} className="group-open:rotate-90" />
                    {es.dice.advanced}
                  </summary>
                  {!pending && (
                    <>
                      <p className="text-wiki-muted mt-1 text-xs">{es.dice.others}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {quickDice
                          .filter((sides) => !(SHAPED_DICE as readonly number[]).includes(sides))
                          .map((sides) => (
                            <button
                              key={sides}
                              type="button"
                              aria-label={es.dice.addDie(sides)}
                              onClick={() => addDie(sides)}
                              className={`bg-wiki-control hover:bg-wiki-hover min-h-8 min-w-11 rounded-[10px] border px-1.5 text-xs font-bold max-md:min-h-11 ${
                                pool[sides] && !typed
                                  ? "border-wiki-accent"
                                  : "border-wiki-glass-line"
                              }`}
                            >
                              {pool[sides] && !typed ? pool[sides] : ""}d{sides}
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                  <Modifiers extras={extras} onChange={setExtras} />
                </details>
              </form>

              <section
                aria-label={es.dice.log}
                data-live={live ? "true" : undefined}
                className="flex flex-col gap-1.5"
              >
                <div className="flex min-h-6 items-center gap-2">
                  <h2 className="t-label flex-1">{es.dice.log}</h2>
                  {live && (
                    <span className="text-wiki-success rounded-full bg-[color-mix(in_srgb,var(--wiki-success)_8%,transparent)] px-2.5 py-0.5 text-[11.5px] font-bold">
                      {es.dice.live}
                    </span>
                  )}
                </div>
                {/* La sesión de juego en curso (F5.4) */}
                {session.loaded && (
                  <div
                    data-session={session.active ? session.active.number : "none"}
                    className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
                  >
                    <p className="flex min-w-0 flex-1 items-center gap-1.5">
                      <FilmSlateIcon size={14} aria-hidden className="text-wiki-decor shrink-0" />
                      <span
                        title={session.active ? sessionName(session.active) : undefined}
                        className={`truncate ${session.active ? "font-bold" : "text-wiki-muted"}`}
                      >
                        {session.active
                          ? es.sessions.activeNow(sessionName(session.active))
                          : es.sessions.noneActive}
                      </span>
                    </p>
                    {manages && session.playthroughId && (
                      <div className={session.active ? "shrink-0" : "w-full"}>
                        <SessionControls
                          worldSlug={worldSlug}
                          playthroughId={session.playthroughId}
                          active={!!session.active}
                          compact
                          onChange={() => void reload()}
                        />
                      </div>
                    )}
                  </div>
                )}

                {entries.length === 0 ? (
                  <p className="text-wiki-muted text-sm">{es.dice.logEmpty}</p>
                ) : (
                  groupBySession(entries).map((group) => {
                    const title = group.session ? sessionName(group.session) : es.sessions.outside;
                    return (
                      <section
                        key={`${group.session?.id ?? "none"}:${group.entries[0]?.id}`}
                        aria-label={title}
                        className="flex flex-col gap-0.5"
                      >
                        <div className="border-wiki-line flex min-h-7 flex-wrap items-center gap-x-2 border-b">
                          <h3
                            title={title}
                            className="text-wiki-muted min-w-0 flex-1 truncate text-[11.5px] font-semibold"
                          >
                            {title}
                          </h3>
                          {manages && (
                            <ConfirmButton
                              label={es.sessions.clearGroup}
                              icon={TrashIcon}
                              disabled={rolling}
                              onConfirm={() => clear(group.session?.id ?? null)}
                            />
                          )}
                        </div>
                        <ol className="flex flex-col gap-0.5">
                          {group.entries.map((entry) => (
                            <RollItem
                              key={entry.id}
                              entry={entry}
                              portraitUrl={
                                entry.who.character && !entry.who.gm
                                  ? portraits[entry.who.character]
                                  : undefined
                              }
                            />
                          ))}
                        </ol>
                      </section>
                    );
                  })
                )}
                {hasMore && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={loadMore}
                    className="text-wiki-link min-h-7 self-start text-xs hover:underline disabled:opacity-50 max-md:min-h-11"
                  >
                    {loadingMore ? es.sessions.loading : es.sessions.loadMore}
                  </button>
                )}
                {manages && entries.length > 0 && (
                  <ConfirmButton
                    label={es.sessions.clearAll}
                    disabled={rolling}
                    onConfirm={() => clear("all")}
                  />
                )}
                <p className="text-wiki-muted text-[11px]">{es.dice.hintButtons}</p>
              </section>
            </>
          )}
        </div>
      </aside>
      <aside
        aria-label={es.panels.dockStrip}
        className={`wiki-glass hidden w-13.5 shrink-0 flex-col items-center gap-1 overflow-y-auto py-1.5 ${strip}`}
      >
        <IconButton
          icon={SidebarSimpleIcon}
          label={es.panels.expandDock}
          className="-scale-x-100"
          onClick={() => toggle(true)}
        />
        <hr className="border-wiki-border my-0.5 w-6" />
        <button
          type="button"
          aria-label={es.nav.dice}
          title={es.nav.dice}
          onClick={show}
          className="hover:bg-wiki-hover rounded-wiki grid size-11 shrink-0 place-items-center"
        >
          <Die sides={20} className="size-8" />
        </button>
        <hr className="border-wiki-border my-0.5 w-6" />
        <ShortcutStrip />
      </aside>
    </>
  );
}

function DieButton({
  sides,
  count,
  onAdd,
}: {
  sides: ShapedDie;
  count: number;
  onAdd: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={count > 0 ? es.dice.addDieCount(sides, count) : es.dice.addDie(sides)}
      title={es.dice.addDie(sides)}
      onClick={onAdd}
      className={`${key} ${count > 0 ? "border-wiki-accent text-wiki-text" : "border-wiki-glass-line"}`}
    >
      <Die sides={sides} tone="line" number={false} className="size-[26px]" />
      <span aria-hidden>d{sides}</span>
      {count > 0 && (
        <span
          aria-hidden
          className="bg-wiki-accent text-wiki-bg absolute top-[3px] right-1 h-[17px] min-w-[17px] rounded-full px-1 text-center text-[11px] leading-[17px] font-extrabold tabular-nums"
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** El último resultado, en grande. Con un solo d20, el 20 y el 1 se notan. */
function LastRoll({
  last,
  idle,
}: {
  last: { label: string; rolls: RolledResult[] } | null;
  /** Lo que dice antes de tirar: como quién se tira. */
  idle: string;
}) {
  return (
    <div role="status" className={`${resultBox} flex-col items-stretch justify-center gap-2`}>
      {!last && <p className="text-wiki-muted text-[12.5px]">{idle}</p>}
      {last?.rolls.map((result, index) => {
        const only = result.terms.length === 1 ? result.terms[0] : undefined;
        const face =
          only && /^1?d20$/.test(only.notation) && only.dice.length === 1
            ? only.dice[0]?.value
            : undefined;
        return (
          <div key={index} className="flex items-center gap-3">
            <strong
              className={`min-w-14 text-center leading-none font-extrabold tabular-nums ${
                last.rolls.length > 1 ? "text-2xl" : "text-[40px]"
              } ${face === 20 ? "text-wiki-success" : face === 1 ? "text-wiki-danger" : ""}`}
            >
              {result.total}
            </strong>
            <span className="text-wiki-muted min-w-0 text-[12.5px] leading-[1.4] break-words tabular-nums">
              {index === 0 && last.label !== result.expression && (
                <b className="text-wiki-text block text-[13.5px]">{last.label}</b>
              )}
              <span className="block">{result.expression}</span>
              {result.terms.length > 0 && (
                <span className="block">
                  {es.dice.diceRolled}:{" "}
                  {result.terms.map((term, position) => (
                    <span key={position}>
                      {position > 0 && " · "}
                      <DiceFaces term={term} />
                    </span>
                  ))}
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Modifiers({ extras, onChange }: { extras: Extras; onChange: (extras: Extras) => void }) {
  const set = (patch: Partial<Extras>) => onChange({ ...extras, ...patch });
  return (
    <>
      <p className="text-wiki-muted mt-3 text-xs">{es.dice.modifiers}</p>
      <div className="mt-1 grid grid-cols-2 items-end gap-2 pb-1 text-xs">
        {extras.advantage !== "none" && (
          <label className="col-span-2 flex flex-col gap-1">
            {es.dice.extraDice}
            <select
              value={extras.extraDice}
              onChange={(event) => set({ extraDice: Number(event.target.value) })}
              className={control}
            >
              {[1, 2, 3].map((count) => (
                <option key={count} value={count}>
                  +{count}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1">
          {es.dice.add}
          <input
            inputMode="numeric"
            value={extras.add}
            onChange={(event) => set({ add: event.target.value.replace(/[^\d-]/g, "") })}
            placeholder="+3 / -2"
            className={control}
          />
        </label>
        <label className="flex flex-col gap-1">
          {es.dice.addLabel}
          <input
            value={extras.addLabel}
            maxLength={60}
            onChange={(event) => set({ addLabel: event.target.value })}
            className={control}
          />
        </label>
        <label className="flex flex-col gap-1">
          {es.dice.times}
          <select
            value={extras.times}
            onChange={(event) => set({ times: Number(event.target.value) })}
            className={control}
          >
            <option value={1}>{es.dice.timesNone}</option>
            {[2, 3, 4].map((times) => (
              <option key={times} value={times}>
                ×{times}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          {es.dice.timesLabel}
          <input
            value={extras.timesLabel}
            maxLength={60}
            onChange={(event) => set({ timesLabel: event.target.value })}
            className={control}
          />
        </label>
        <label className="flex flex-col gap-1">
          {es.dice.repeat}
          <select
            value={extras.repeat}
            onChange={(event) => set({ repeat: Number(event.target.value) })}
            className={control}
          >
            {[1, 2, 3, 4, 5, 6, 8, 10].map((count) => (
              <option key={count} value={count}>
                {es.dice.repeatTimes(count)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </>
  );
}
