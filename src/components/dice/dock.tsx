"use client";

import { FilmSlateIcon } from "@/components/icons/film-slate";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { SidebarSimpleIcon } from "@/components/icons/sidebar-simple";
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
import type { RolledTerm } from "@/engines/dice/roll";
import { es } from "@/i18n/es";
import { UseEntry } from "./use-entry";
import { type Pool, poolFormula } from "@/lib/dice/pool";
import { groupBySession, type RollEntry, type SessionRef, sessionName } from "@/lib/dice/log";
import {
  defaultVisibility,
  type Modifier,
  quickDice,
  type RollVisibility,
} from "@/lib/dice/roll-input";
import { getRealtimeClient } from "@/lib/supabase-browser";
import { ConfirmButton, SessionControls } from "@/components/sessions/session-controls";
import { fetchRollLog, type RolledResult, rollDice } from "@/server/actions/dice";
import { clearRollLog } from "@/server/actions/sessions";

// La columna derecha: los dados de la mesa (F5.3) y los accesos de cada uno. En el celular es una hoja que sube desde abajo.
// Se eligen los dados y el modificador y se tira; la fórmula libre y los modificadores al vuelo (DICE-04) están a un toque.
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
  const { state, update, sheet, setSheet } = useWorkspace();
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
  const open = state.dockTab === "dice" && (phone ? sheet === "dock" : (state.dock ?? wide));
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
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, startLoadingMore] = useTransition();
  /** La partida del registro y su sesión en curso (las dice el servidor). */
  const [session, setSession] = useState<{
    playthroughId: string | null;
    active: SessionRef | null;
    /** Ya llegó del servidor (hasta entonces no se dice nada de la sesión). */
    loaded: boolean;
  }>({ playthroughId: null, active: null, loaded: false });
  const [last, setLast] = useState<{ label: string; rolls: RolledResult[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rolling, startRolling] = useTransition();
  /** El aviso de tiradas nuevas está conectado (tiempo real). */
  const [live, setLive] = useState(false);
  const openRef = useRef(open);
  const reload = useCallback(async () => {
    const log = await fetchRollLog(worldSlug);
    setEntries(log.entries);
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
    update((before) => ({ ...before, dockTab: "dice", dock: true }));
    if (window.matchMedia(PHONE).matches) setSheet("dock");
  }, [setSheet, update]);
  // El registro se pide al abrir, y cada vez que llega un aviso de tirada nueva de la partida
  useEffect(() => {
    openRef.current = open;
    if (!open) return;
    const timer = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(timer);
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
    (what: Pending, chosen: Extras) => {
      setError(null);
      startRolling(async () => {
        const outcome = await rollDice({
          worldSlug,
          formula: what.formula,
          label: what.label || undefined,
          sourcePageId: what.sourcePageId,
          modifiers: modifiersOf(chosen),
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
  const chosen = typed || poolFormula(pool, modifier);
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
    if (pending) roll(pending, extras);
    else if (chosen) roll({ formula: chosen, label: "" }, extras);
  };

  const shown =
    state.dock === null ? "md:hidden wide:flex" : state.dock ? "md:flex" : "md:hidden";
  const strip =
    state.dock === null ? "md:flex wide:hidden" : state.dock ? "md:hidden" : "md:flex";
  const toggle = (dock: boolean) => update((before) => ({ ...before, dock }));
  const tab = (id: "dice" | "shortcuts", label: string) => (
    <button
      type="button"
      aria-pressed={state.dockTab === id}
      onClick={() => update((before) => ({ ...before, dockTab: id }))}
      className="font-display text-wiki-muted hover:text-wiki-text aria-pressed:border-wiki-accent aria-pressed:text-wiki-text h-full border-b-2 border-transparent px-2 text-[17px] aria-pressed:font-bold"
    >
      {label}
    </button>
  );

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
        className={`bg-wiki-canvas min-h-0 flex-col md:relative md:z-10 md:w-72 md:shrink-0 md:rounded-[var(--wiki-radius-panel)] ${shown} ${
          sheet === "dock"
            ? "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:flex max-md:h-[80dvh] max-md:rounded-t-2xl"
            : "max-md:hidden"
        }`}
      >
        <header className="border-wiki-border/70 flex h-14 shrink-0 items-center border-b pr-1.5 pl-2 md:h-11">
          {tab("dice", es.dice.title)}
          {tab("shortcuts", es.panels.shortcuts)}
          <span className="flex-1" />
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
            className="md:hidden"
            onClick={() => setSheet(null)}
          />
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-3 py-3 text-[15px]">
          {state.dockTab === "shortcuts" ? (
            <Shortcuts />
          ) : (
            <>
              {error ? (
                <p role="alert" className="text-wiki-danger flex min-h-16 items-center text-sm">
                  {error}
                </p>
              ) : (
                <LastRoll last={last} />
              )}

              <form onSubmit={submit} className="flex flex-col gap-3">
                {pending ? (
                  <div className="border-wiki-accent bg-wiki-panel flex items-center gap-2 border-l-2 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="text-wiki-muted block text-xs">{es.dice.fromButton}</span>
                      <strong>{pending.label}</strong>{" "}
                      <code className="text-wiki-muted">{pending.formula}</code>
                    </span>
                    <button
                      type="button"
                      onClick={() => setPending(null)}
                      className="text-wiki-link min-h-9 text-sm hover:underline"
                    >
                      {es.dice.clearButton}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-y-1">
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
                      className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki text-sm"
                    >
                      {es.dice.empty}
                    </button>
                  </div>
                )}

                <div className="flex gap-2">
                  {!pending && !typed && (
                    <div className="bg-wiki-bg border-wiki-border/70 rounded-wiki flex items-center border">
                      <IconButton
                        icon={MinusIcon}
                        label={es.dice.minusOne}
                        small
                        iconSize={16}
                        onClick={() => setModifier((current) => Math.max(-99, current - 1))}
                      />
                      <b
                        title={es.dice.modifierValue(modifier)}
                        className="min-w-7 text-center font-semibold tabular-nums"
                      >
                        {modifier > 0 ? `+${modifier}` : modifier}
                      </b>
                      <IconButton
                        icon={PlusIcon}
                        label={es.dice.plusOne}
                        small
                        iconSize={16}
                        onClick={() => setModifier((current) => Math.min(99, current + 1))}
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={rolling || !!blockedReason || (!pending && !chosen)}
                    className="bg-wiki-accent text-wiki-bg rounded-wiki min-h-12 min-w-0 flex-1 truncate px-3 font-semibold tabular-nums disabled:opacity-50 md:min-h-10"
                  >
                    {rolling ? es.dice.rolling : `${es.dice.roll} ${pending ? "" : chosen}`.trim()}
                  </button>
                </div>

                {isGm && <ShowToPlayers visibility={visibility} onVisibility={setVisibility} />}
                {blockedReason ? (
                  <p className="text-wiki-warning text-sm">{blockedReason}</p>
                ) : (
                  rollingAs && <p className="text-wiki-muted text-[12.5px]">{rollingAs}</p>
                )}

                <details
                  // Con clic derecho en un botón de tirada, los modificadores salen ya abiertos
                  key={pending ? `button:${pending.formula}` : "tray"}
                  open={!!pending}
                  className="border-wiki-border/70 border-y py-1.5"
                >
                  <summary className="text-wiki-muted hover:text-wiki-text min-h-9 cursor-pointer content-center text-sm font-semibold">
                    {es.dice.advanced}
                  </summary>
                  {!pending && (
                    <>
                      <label className="mt-1 flex flex-col gap-1 text-xs">
                        {es.dice.formula}
                        <input
                          value={formula}
                          onChange={(event) => setFormula(event.target.value)}
                          placeholder={es.dice.formulaPlaceholder}
                          className="border-wiki-border bg-wiki-bg rounded-wiki min-h-9 border px-2 font-mono text-sm"
                          spellCheck={false}
                        />
                      </label>
                      <p className="text-wiki-muted mt-2 text-xs">{es.dice.others}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {quickDice
                          .filter((sides) => !(SHAPED_DICE as readonly number[]).includes(sides))
                          .map((sides) => (
                            <button
                              key={sides}
                              type="button"
                              aria-label={es.dice.addDie(sides)}
                              onClick={() => addDie(sides)}
                              className={`rounded-wiki min-h-9 min-w-11 px-1.5 text-sm md:min-h-8 ${
                                pool[sides] && !typed
                                  ? "bg-wiki-selected font-semibold"
                                  : "bg-wiki-hover"
                              }`}
                            >
                              {pool[sides] && !typed ? pool[sides] : ""}d{sides}
                            </button>
                          ))}
                      </div>
                    </>
                  )}
                  <Modifiers
                    extras={extras}
                    onChange={setExtras}
                    visibility={visibility}
                    onVisibility={setVisibility}
                    isGm={isGm}
                  />
                </details>
              </form>

              <section
                aria-label={es.dice.log}
                data-live={live ? "true" : undefined}
                className="flex flex-col gap-2"
              >
                <h3 className="flex items-center gap-2 text-sm font-bold">
                  {es.dice.log}
                  {live && (
                    <span className="text-wiki-success flex items-center gap-1 text-[11px] font-normal">
                      <span aria-hidden className="bg-wiki-success size-2 rounded-full" />
                      {es.dice.live}
                    </span>
                  )}
                </h3>
                {/* La sesión de juego en curso (F5.4) */}
                {session.loaded && (
                  <div
                    data-session={session.active ? session.active.number : "none"}
                    className="border-wiki-border rounded-wiki flex flex-col gap-2 border px-3 py-2 text-xs"
                  >
                    <p className="flex items-center gap-1">
                      <FilmSlateIcon size={14} aria-hidden className="text-wiki-decor" />
                      {session.active ? (
                        <strong>{es.sessions.activeNow(sessionName(session.active))}</strong>
                      ) : (
                        <span className="text-wiki-muted">{es.sessions.noneActive}</span>
                      )}
                    </p>
                    {manages && session.playthroughId && (
                      <SessionControls
                        worldSlug={worldSlug}
                        playthroughId={session.playthroughId}
                        active={!!session.active}
                        onChange={() => void reload()}
                      />
                    )}
                  </div>
                )}

                {entries.length === 0 ? (
                  <p className="text-wiki-muted text-sm">{es.dice.logEmpty}</p>
                ) : (
                  groupBySession(entries).map((group) => (
                    <section
                      key={`${group.session?.id ?? "none"}:${group.entries[0]?.id}`}
                      aria-label={group.session ? sessionName(group.session) : es.sessions.outside}
                      className="flex flex-col gap-2"
                    >
                      <h4 className="text-wiki-muted border-wiki-border flex items-center gap-2 border-b pb-0.5 text-[11px] font-bold tracking-wide uppercase">
                        <span className="min-w-0 flex-1">
                          {group.session ? sessionName(group.session) : es.sessions.outside}
                        </span>
                        {manages && (
                          <ConfirmButton
                            label={es.sessions.clearGroup}
                            disabled={rolling}
                            onConfirm={() => clear(group.session?.id ?? null)}
                          />
                        )}
                      </h4>
                      <ol className="flex flex-col">
                        {group.entries.map((entry) => (
                          <RollItem key={entry.id} entry={entry} />
                        ))}
                      </ol>
                    </section>
                  ))
                )}
                {hasMore && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={loadMore}
                    className="text-wiki-link self-start text-xs hover:underline disabled:opacity-50"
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
        className={`bg-wiki-canvas hidden w-13 shrink-0 flex-col items-center gap-1 overflow-y-auto rounded-[var(--wiki-radius-panel)] py-1 ${strip}`}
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
      className="hover:bg-wiki-hover rounded-wiki relative grid h-16 place-items-center md:h-14"
    >
      <Die sides={sides} tone={count > 0 ? "on" : "idle"} className="size-12 md:size-11" />
      {count > 0 && (
        <span
          aria-hidden
          className="text-wiki-accent absolute top-0.5 right-1.5 text-[13.5px] font-bold"
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** El resultado en grande. Con un solo d20, el 20 y el 1 se notan. */
function LastRoll({ last }: { last: { label: string; rolls: RolledResult[] } | null }) {
  return (
    <div role="status" className="flex min-h-16 flex-col justify-center gap-1">
      {!last && <p className="text-wiki-muted text-sm">{es.dice.pickDice}</p>}
      {last?.rolls.map((result, index) => {
        const only = result.terms.length === 1 ? result.terms[0] : undefined;
        const face =
          only && /^1?d20$/.test(only.notation) && only.dice.length === 1
            ? only.dice[0]?.value
            : undefined;
        return (
          <div key={index} className="flex items-center gap-3">
            <strong
              className={`leading-none font-bold tabular-nums ${
                last.rolls.length > 1 ? "text-3xl" : "text-[56px] tracking-tight"
              } ${face === 20 ? "text-wiki-success" : face === 1 ? "text-wiki-danger" : ""}`}
            >
              {result.total}
            </strong>
            <span className="min-w-0 leading-snug">
              {index === 0 && <span className="block truncate">{last.label}</span>}
              <Breakdown terms={result.terms} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Modifiers({
  extras,
  onChange,
  visibility,
  onVisibility,
  isGm,
}: {
  extras: Extras;
  onChange: (extras: Extras) => void;
  visibility: RollVisibility;
  onVisibility: (visibility: RollVisibility) => void;
  isGm: boolean;
}) {
  const set = (patch: Partial<Extras>) => onChange({ ...extras, ...patch });
  const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
  return (
    <>
      <p className="text-wiki-muted mt-3 text-xs">{es.dice.modifiers}</p>
      <div className="mt-1 grid grid-cols-2 gap-2 pb-1 text-xs">
        <fieldset className="col-span-2 flex flex-wrap items-center gap-2">
          <legend className="sr-only">{es.dice.advantage}</legend>
          {(["none", "adv", "dis"] as const).map((mode) => (
            <label key={mode} className="flex items-center gap-1">
              <input
                type="radio"
                name="advantage"
                checked={extras.advantage === mode}
                onChange={() => set({ advantage: mode })}
              />
              {mode === "none"
                ? es.dice.normal
                : mode === "adv"
                  ? es.dice.advantage
                  : es.dice.disadvantage}
            </label>
          ))}
          {extras.advantage !== "none" && (
            <label className="flex items-center gap-1">
              {es.dice.extraDice}
              <select
                value={extras.extraDice}
                onChange={(event) => set({ extraDice: Number(event.target.value) })}
                className={field}
              >
                {[1, 2, 3].map((count) => (
                  <option key={count} value={count}>
                    +{count}
                  </option>
                ))}
              </select>
            </label>
          )}
        </fieldset>
        <label className="flex flex-col gap-1">
          {es.dice.add}
          <input
            inputMode="numeric"
            value={extras.add}
            onChange={(event) => set({ add: event.target.value.replace(/[^\d-]/g, "") })}
            placeholder="+3 / -2"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          {es.dice.addLabel}
          <input
            value={extras.addLabel}
            maxLength={60}
            onChange={(event) => set({ addLabel: event.target.value })}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          {es.dice.times}
          <select
            value={extras.times}
            onChange={(event) => set({ times: Number(event.target.value) })}
            className={field}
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
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          {es.dice.repeat}
          <select
            value={extras.repeat}
            onChange={(event) => set({ repeat: Number(event.target.value) })}
            className={field}
          >
            {[1, 2, 3, 4, 5, 6, 8, 10].map((count) => (
              <option key={count} value={count}>
                {es.dice.repeatTimes(count)}
              </option>
            ))}
          </select>
        </label>
        {/* Un jugador, como mucho en privado con el GM (D-03, D-04); el GM tiene su casilla a la vista */}
        {!isGm && (
          <label className="flex flex-col gap-1">
            {es.dice.visibility}
            <select
              value={visibility}
              onChange={(event) => onVisibility(event.target.value as RollVisibility)}
              className={field}
            >
              <option value="all">{es.dice.visibilities.all}</option>
              <option value="private">{es.dice.visibilities.private}</option>
            </select>
          </label>
        )}
      </div>
    </>
  );
}

/** La casilla del GM: sin tildar, los jugadores solo saben que tiró. */
function ShowToPlayers({
  visibility,
  onVisibility,
}: {
  visibility: RollVisibility;
  onVisibility: (visibility: RollVisibility) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-7">
      <input
        type="checkbox"
        checked={visibility === "all"}
        onChange={(event) => onVisibility(event.target.checked ? "all" : "gm")}
        className="accent-wiki-accent size-4"
      />
      {es.dice.showToPlayers}
    </label>
  );
}

function RollItem({ entry }: { entry: RollEntry }) {
  if (entry.kind === "use") return <UseEntry entry={entry} />;
  const time = new Date(entry.createdAt).toLocaleTimeString("es", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const who = entry.who.gm
    ? es.dice.gm
    : entry.who.character
      ? `${entry.who.character} (${entry.who.player})`
      : entry.who.player;
  if (entry.secret) {
    return (
      <li className={`${logRow} text-wiki-muted text-sm`}>
        <span className={logFace}>
          <LockSimpleIcon size={14} aria-hidden />
        </span>
        {es.dice.secretRoll}
        <span className="text-xs">{time}</span>
      </li>
    );
  }
  return (
    <li className={logRow}>
      <span aria-hidden className={logFace}>
        {(entry.who.gm ? es.dice.gm : (entry.who.character ?? entry.who.player)).slice(0, 1)}
      </span>
      <div className="min-w-0 leading-snug">
        <p className="truncate">{entry.label || es.dice.loose}</p>
        <p className="text-wiki-muted text-[12.5px]">
          {who}, {time}
          {entry.visibility !== "all" && (
            <span className="text-[var(--vis-gm)]">
              {" "}
              {entry.visibility === "gm" ? es.dice.secretBadge : es.dice.privateBadge}
            </span>
          )}
        </p>
        <details className="text-wiki-muted text-[12.5px]">
          <summary className="cursor-pointer truncate">
            <code>{entry.expression}</code>
          </summary>
          {entry.result ? (
            <Breakdown terms={entry.result.terms} />
          ) : (
            <span>{es.dice.invalidRoll}</span>
          )}
          {entry.originalFormula && entry.originalFormula !== entry.expression && (
            <code className="block">{`${entry.originalFormula} → ${entry.expression}`}</code>
          )}
          {entry.modifiers.length > 0 && (
            <span className="block">{entry.modifiers.join(" · ")}</span>
          )}
        </details>
      </div>
      <strong className="text-[19px] font-semibold tabular-nums">
        {entry.result ? entry.result.total : "—"}
      </strong>
    </li>
  );
}

const logRow =
  "border-wiki-border/70 grid grid-cols-[1.625rem_1fr_auto] items-center gap-2.5 border-t py-1.5";
const logFace =
  "bg-wiki-selected text-wiki-text font-display grid size-6.5 place-items-center rounded-full text-sm font-bold uppercase";

/** El desglose por dado: "4d6kh3 [6, 5, ~~2~~, 4] = 15", con los descartados tachados (DICE-02). */
function Breakdown({ terms }: { terms: RolledTerm[] }) {
  return (
    <span className="text-wiki-muted min-w-0 text-xs break-words">
      {terms.map((term, index) => (
        <span key={index}>
          {index > 0 && " · "}
          {term.notation} [
          {term.dice.map((die, position) => (
            <span key={position}>
              {position > 0 && ", "}
              {die.kept ? die.value : <s aria-label={`${die.value} (descartado)`}>{die.value}</s>}
            </span>
          ))}
          ] = {term.subtotal}
        </span>
      ))}
    </span>
  );
}
