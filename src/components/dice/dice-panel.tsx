"use client";

import { FilmSlateIcon } from "@/components/icons/film-slate";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { XIcon } from "@/components/icons/x";
import { usePathname } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { RolledTerm } from "@/engines/dice/roll";
import { es } from "@/i18n/es";
import { UseEntry } from "./use-entry";
import { groupBySession, type RollEntry, type SessionRef, sessionName } from "@/lib/dice/log";
import {
  defaultVisibility,
  type Modifier,
  quickDice,
  type RollVisibility,
} from "@/lib/dice/roll-input";
import { getRealtimeClient } from "@/lib/supabase-browser";
import {
  DICE_PANEL_EVENT,
  type DicePanelState,
  type PanelMode,
} from "@/components/dice/dice-events";
import { ConfirmButton, SessionControls } from "@/components/sessions/session-controls";
import { fetchRollLog, type RolledResult, rollDice } from "@/server/actions/dice";
import { clearRollLog } from "@/server/actions/sessions";

// Los dados de la mesa (F5.3), en cualquier pantalla del mundo (DICE-06): los botones "Dados" y
// "Registro de tiradas" de la barra (data-open-dice) abren la bandeja (fórmula libre y dados rápidos), los modificadores al vuelo (DICE-04) y el
// registro de la partida, que se actualiza solo cuando alguien tira (LOG-01, tiempo real).
// Los botones de tirada del texto ([Ataque: 1d20 + @fuerza], DICE-03) se escuchan desde aquí:
// clic = tirar; clic derecho o mantener pulsado = abrir los modificadores con esa tirada.
// F5.4: el registro va agrupado por sesión de juego, se pide por páginas, y el GM inicia y
// termina la sesión y puede borrar tiradas (LOG-05, SES-01).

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

export function DicePanel({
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
  const [open, setOpen] = useState(false);
  /** "dice": la bandeja para tirar; "log": solo el registro (botón "Registro"). */
  const [mode, setMode] = useState<PanelMode>("dice");
  // Al ir a otra página (p. ej. "Ficha" en la barra de abajo) el panel se cierra y deja verla
  const pathname = usePathname();
  const [seenPath, setSeenPath] = useState(pathname);
  /**
   * Las tiradas del GM nacen secretas. Lo que elija vale mientras el panel está abierto: al cerrarlo vuelve a secreta,
   * para que un botón de tirada del texto nunca muestre un resultado sin que la casilla esté a la vista.
   */
  const [visibility, setVisibility] = useState<RollVisibility>(defaultVisibility(isGm));
  const close = useCallback(() => {
    setOpen(false);
    if (isGm) setVisibility(defaultVisibility(true));
  }, [isGm]);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    close();
  }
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
  const modeRef = useRef(mode);
  useEffect(() => {
    openRef.current = open;
    modeRef.current = mode;
    // La barra de abajo del móvil marca "Dados" o "Registro" mientras el panel está abierto
    window.dispatchEvent(
      new CustomEvent<DicePanelState>(DICE_PANEL_EVENT, { detail: { open, mode } }),
    );
  }, [open, mode]);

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

  // El registro se pide al abrir, y cada vez que llega un aviso de tirada nueva de la partida
  const show = useCallback(
    (what: PanelMode = "dice") => {
      setMode(what);
      setOpen(true);
      void reload();
    },
    [reload],
  );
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
        setMode("dice");
        setOpen(true);
        if (!outcome.ok) {
          setError(outcome.error);
          return;
        }
        setLast({ label: what.label || what.formula, rolls: outcome.rolls });
        setExtras(noExtras);
        await reload();
      });
    },
    [reload, visibility, worldSlug],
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
      const opener = (event.target as Element | null)?.closest<HTMLElement>("[data-open-dice]");
      if (opener) {
        event.preventDefault();
        const wanted: PanelMode = opener.dataset.openDice === "log" ? "log" : "dice";
        // Pulsar otra vez el mismo botón lo cierra
        if (openRef.current && modeRef.current === wanted) close();
        else show(wanted);
        return;
      }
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
  }, [blockedReason, close, roll, show]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) roll(pending, extras);
    else if (formula.trim()) roll({ formula, label: "" }, extras);
  };

  return (
    <>
      {open && (
        <aside
          aria-label={es.dice.title}
          className="border-wiki-border bg-wiki-canvas fixed inset-x-0 bottom-14 z-40 flex max-h-[calc(85vh-3.5rem)] flex-col border-t shadow-2xl sm:inset-x-auto sm:top-14 sm:right-0 sm:max-h-none sm:w-96 sm:border-t-0 sm:border-l md:bottom-0"
        >
          <header className="border-wiki-border flex items-center justify-between border-b px-4 py-2">
            <h2 className="font-display text-wiki-accent text-lg font-bold">
              {mode === "log" ? es.shell.rollLog : es.dice.title}
            </h2>
            <button
              type="button"
              aria-label={es.dice.close}
              onClick={close}
              className="text-wiki-muted hover:text-wiki-text"
            >
              <XIcon size={18} />
            </button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            {blockedReason ? (
              <p className="text-wiki-warning text-sm">{blockedReason}</p>
            ) : (
              rollingAs && <p className="text-wiki-muted text-xs">{rollingAs}</p>
            )}

            {mode === "dice" && (
              <>
                {/* Bandeja (DICE-06) */}
                <form onSubmit={submit} className="flex flex-col gap-2">
                  {pending ? (
                    <div className="border-wiki-accent rounded-wiki flex items-center gap-2 border px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="text-wiki-muted block text-xs">{es.dice.fromButton}</span>
                        <strong>{pending.label}</strong>{" "}
                        <code className="text-wiki-muted">{pending.formula}</code>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPending(null)}
                        className="text-wiki-link text-xs hover:underline"
                      >
                        {es.dice.clearButton}
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col gap-1 text-xs">
                      {es.dice.formula}
                      <input
                        value={formula}
                        onChange={(event) => setFormula(event.target.value)}
                        placeholder={es.dice.formulaPlaceholder}
                        className="border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1.5 font-mono text-sm"
                        spellCheck={false}
                      />
                    </label>
                  )}

                  <Modifiers
                    // Con clic derecho en un botón de tirada, los modificadores salen ya abiertos
                    key={pending ? `button:${pending.formula}` : "tray"}
                    expanded={!!pending}
                    extras={extras}
                    onChange={setExtras}
                    visibility={visibility}
                    onVisibility={setVisibility}
                    isGm={isGm}
                  />

                  {isGm && <ShowToPlayers visibility={visibility} onVisibility={setVisibility} />}

                  <button
                    type="submit"
                    disabled={rolling || !!blockedReason || (!pending && !formula.trim())}
                    className="bg-wiki-accent text-wiki-bg rounded-wiki px-3 py-2 font-bold disabled:opacity-50"
                  >
                    {rolling ? es.dice.rolling : es.dice.roll}
                  </button>
                </form>

                <div className="flex flex-col gap-1">
                  <p className="text-wiki-muted text-xs">{es.dice.quick}</p>
                  <div className="flex flex-wrap gap-1">
                    {quickDice.map((sides) => (
                      <button
                        key={sides}
                        type="button"
                        aria-label={es.dice.quickDie(sides)}
                        disabled={rolling || !!blockedReason}
                        onClick={() => roll({ formula: `1d${sides}`, label: "" }, extras)}
                        className="border-wiki-border hover:border-wiki-accent rounded-wiki min-w-11 border px-1.5 py-1 text-sm disabled:opacity-50"
                      >
                        d{sides}
                      </button>
                    ))}
                  </div>
                </div>

                {error && (
                  <p role="alert" className="text-wiki-danger text-sm">
                    {error}
                  </p>
                )}
                {last && !error && (
                  <div
                    role="status"
                    className="border-wiki-accent bg-wiki-panel rounded-wiki flex flex-col gap-1 border p-3"
                  >
                    <span className="text-wiki-muted text-xs">{last.label}</span>
                    {last.rolls.map((result, index) => (
                      <span key={index} className="flex items-baseline gap-2">
                        <strong className="text-wiki-accent text-2xl tabular-nums">
                          {result.total}
                        </strong>
                        <Breakdown terms={result.terms} />
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}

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
                    <FilmSlateIcon size={14} aria-hidden className="text-wiki-accent" />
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
                    <ol className="flex flex-col gap-2">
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
          </div>
        </aside>
      )}
    </>
  );
}

function Modifiers({
  expanded,
  extras,
  onChange,
  visibility,
  onVisibility,
  isGm,
}: {
  expanded: boolean;
  extras: Extras;
  onChange: (extras: Extras) => void;
  visibility: RollVisibility;
  onVisibility: (visibility: RollVisibility) => void;
  isGm: boolean;
}) {
  const set = (patch: Partial<Extras>) => onChange({ ...extras, ...patch });
  const field = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
  return (
    <details open={expanded} className="border-wiki-border rounded-wiki border px-3 py-2">
      <summary className="cursor-pointer text-sm font-bold">{es.dice.modifiers}</summary>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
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
    </details>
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
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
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
      <li className="border-wiki-border text-wiki-muted rounded-wiki flex items-center gap-2 border border-dashed px-3 py-2 text-sm">
        <LockSimpleIcon size={14} aria-hidden /> {es.dice.secretRoll}
        <span className="ml-auto text-xs">{time}</span>
      </li>
    );
  }
  return (
    <li className="border-wiki-border bg-wiki-panel rounded-wiki flex flex-col gap-0.5 border px-3 py-2">
      <div className="flex items-baseline gap-2 text-xs">
        <span className="font-bold">{who}</span>
        {entry.label && <span className="text-wiki-text">· {entry.label}</span>}
        {entry.visibility !== "all" && (
          <span className="text-[var(--vis-gm)]">
            {entry.visibility === "gm" ? es.dice.secretBadge : es.dice.privateBadge}
          </span>
        )}
        <span className="text-wiki-muted ml-auto">{time}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <strong className="text-wiki-accent text-xl tabular-nums">
          {entry.result ? entry.result.total : "—"}
        </strong>
        {entry.result ? (
          <Breakdown terms={entry.result.terms} />
        ) : (
          <span className="text-wiki-muted text-xs">{es.dice.invalidRoll}</span>
        )}
      </div>
      <code className="text-wiki-muted text-[11px]">
        {entry.originalFormula && entry.originalFormula !== entry.expression
          ? `${entry.originalFormula} → ${entry.expression}`
          : entry.expression}
      </code>
      {entry.modifiers.length > 0 && (
        <span className="text-wiki-muted text-[11px]">{entry.modifiers.join(" · ")}</span>
      )}
    </li>
  );
}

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
