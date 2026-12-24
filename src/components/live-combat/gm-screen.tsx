"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { inputClass } from "@/components/bestiary/ui";
import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { ArrowRightIcon } from "@/components/icons/arrow-right";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { EyeIcon } from "@/components/icons/eye";
import { CheckIcon } from "@/components/icons/check";
import { CloudSlashIcon } from "@/components/icons/cloud-slash";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FlagIcon } from "@/components/icons/flag";
import { InfoIcon } from "@/components/icons/info";
import { UserPlusIcon } from "@/components/icons/user-plus";
import { XIcon } from "@/components/icons/x";
import { IconButton } from "@/components/shell/ui";
import { esLiveCombat } from "@/i18n/live-combat";
import { newAttack } from "@/lib/live-combat/attack";
import {
  addNote,
  bestAttack,
  changeHp,
  finish,
  get,
  isUp,
  makeFighter,
  nameOf,
  passTurn,
  reinforce,
} from "@/lib/live-combat/fight";
import { MAX_FIGHTERS } from "@/lib/live-combat/schema";
import { tableView } from "@/lib/live-combat/player-view";
import { applyOutcome } from "@/lib/live-combat/simulate";
import { TABLE_COOKIE } from "@/lib/live-combat/table-cookie";
import type { Fight } from "@/lib/live-combat/types";
import type { CombatDesk } from "@/server/queries/live-combat";
import { Catalog, type Incoming } from "./catalog";
import { Ending } from "./ending";
import { FightList, type OpenMenu } from "./fight-list";
import { CombatModes } from "./modes";
import { TurnNotes } from "./notes";
import { Avatar, digits, list, Note, Popover, useLatest, whole } from "./parts";
import { CoverMenu, EffectMenu, FighterMenu, StateMenu } from "./row-menu";
import { Setup } from "./setup";
import { SimulationDialog } from "./simulation";
import { TableScreen } from "./table-screen";
import { dropAttack, TurnPanel } from "./turn-panel";
import { type LiveCombat, useLiveCombat } from "./use-live-combat";

const { desk: t, did, sync } = esLiveCombat;

/** Combate en vivo, la pantalla del GM: armar, pelear y terminar. */
export function LiveCombatDesk({
  worldSlug,
  desk,
  onTable = false,
}: {
  worldSlug: string;
  desk: CombatDesk;
  /** Quedó puesta la Vista de jugador: al recargar no se tiene que ver lo del GM. */
  onTable?: boolean;
}) {
  const router = useRouter();
  const live = useLiveCombat({
    worldSlug,
    playthroughId: desk.playthrough.id,
    initial: desk.combat,
  });
  const { combat, notice, setNotice, unsaved } = live;
  const fight = combat?.fight;
  const { room } = desk;
  const [table, setTable] = useState(onTable);
  /** La que se está simulando; `fresh`: recién armada, todavía no empezó. */
  const [trying, setTrying] = useState<{ fight: Fight; fresh: boolean } | null>(null);
  const share = (on: boolean) => {
    // Doce horas: más que una sesión de juego, y no queda puesta para siempre
    document.cookie = `${TABLE_COOKIE}=${on ? "1; max-age=43200" : "; max-age=0"}; path=/w; samesite=lax`;
    setTable(on);
  };
  if (table)
    return (
      <TableScreen
        view={fight ? tableView(fight) : { state: "none" }}
        onExit={() => share(false)}
      />
    );
  return (
    <div className="touch-form flex flex-col gap-2">
      <Header
        live={live}
        playthrough={desk.playthrough.name}
        onShare={() => share(true)}
        onSimulate={() => fight && setTrying({ fight, fresh: false })}
      />
      {!fight && <CombatModes worldSlug={worldSlug} now="fight" />}
      {trying && (
        <SimulationDialog
          fight={trying.fight}
          onClose={() => setTrying(null)}
          onApply={async (outcome) => {
            if (trying.fresh && !(await live.begin(trying.fight))) return false;
            live.commit(did.simulated, (f) => applyOutcome(f, outcome));
            return true;
          }}
        />
      )}
      {unsaved && (
        <Note icon={CloudSlashIcon} live>
          <span className="min-w-0 flex-1">{sync.unsaved}</span>
          <button type="button" onClick={() => void live.retry()} className="btn btn-sm">
            {sync.retry}
          </button>
        </Note>
      )}
      {notice && (
        <Note icon={InfoIcon} live>
          <span className="min-w-0 flex-1">{notice}</span>
          <IconButton
            icon={XIcon}
            label={t.closeNotice}
            small
            iconSize={16}
            onClick={() => setNotice(null)}
          />
        </Note>
      )}
      {room && fight && fight.origin?.roomId !== room.origin.roomId && (
        <Note icon={InfoIcon}>
          <span className="min-w-0 flex-1">{esLiveCombat.room.busy(room.origin.room)}</span>
        </Note>
      )}
      {!combat || !fight ? (
        // Otra sala, o la misma con otros enemigos: se arma de nuevo
        <Setup
          key={JSON.stringify(room?.origin)}
          worldSlug={worldSlug}
          desk={desk}
          onStart={async (fighters) => {
            const ready = await live.prepare(fighters, room?.origin ?? null);
            return ready !== null && live.begin(ready);
          }}
          onSimulate={async (fighters) => {
            const ready = await live.prepare(fighters, room?.origin ?? null);
            if (ready) setTrying({ fight: ready, fresh: true });
          }}
        />
      ) : fight.summary ? (
        <Ending
          worldSlug={worldSlug}
          fight={fight}
          summary={fight.summary}
          live={live}
          // La vida del grupo y los estados que siguen cambiaron
          onClosed={(next) => {
            if (next) router.push(next);
            // Sin la sala en la dirección: la próxima pelea empieza de cero
            else if (room) router.replace(`/w/${worldSlug}/combate`);
            else router.refresh();
          }}
        />
      ) : (
        <FightDesk key={combat.id} worldSlug={worldSlug} desk={desk} live={live} fight={fight} />
      )}
    </div>
  );
}

function Header({
  live,
  playthrough,
  onShare,
  onSimulate,
}: {
  live: LiveCombat;
  playthrough: string;
  onShare: () => void;
  onSimulate: () => void;
}) {
  const { combat } = live;
  const fighting = combat && !combat.fight.summary;
  const last = combat?.undos.at(-1);
  return (
    <header className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1.5">
      <h1 className="text-2xl font-bold">{esLiveCombat.title}</h1>
      {fighting ? (
        <span className="border-wiki-glass-line-strong bg-wiki-control inline-flex h-7 shrink-0 items-center rounded-full border px-3 text-sm font-bold">
          {t.round(combat.fight.round)}
        </span>
      ) : (
        <span
          title={esLiveCombat.gmOnlyHint}
          className="border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm inline-flex h-6 shrink-0 items-center gap-1 rounded-full border border-dashed px-2 text-xs font-bold"
        >
          <EyeSlashIcon size={14} />
          {playthrough}
        </span>
      )}
      <span className="flex-1" />
      {combat && (
        <button
          type="button"
          aria-label={esLiveCombat.table.title}
          title={esLiveCombat.table.hint}
          onClick={onShare}
          className="btn"
        >
          <EyeIcon size={18} />
          <span className="pane-md:inline hidden">{esLiveCombat.table.title}</span>
        </button>
      )}
      {combat && (
        <button
          type="button"
          disabled={!last}
          aria-label={last ? t.undoWhat(last) : t.undo}
          title={last ? t.undoWhat(last) : t.undo}
          onClick={() => void live.undo()}
          className="btn"
        >
          <ArrowCounterClockwiseIcon size={18} />
          <span className="hidden @min-[60rem]/panel:inline">{t.undo}</span>
          {last && (
            <small className="text-wiki-muted hidden max-w-48 @min-[72rem]/panel:inline truncate font-normal">
              {last}
            </small>
          )}
        </button>
      )}
      {fighting && <FightActions live={live} onSimulate={onSimulate} />}
    </header>
  );
}

const REINFORCE = "live-combat:reinforce";
const FightActions = ({ live, onSimulate }: { live: LiveCombat; onSimulate: () => void }) => (
  <>
    <button
      type="button"
      aria-label={esLiveCombat.sim.open}
      title={esLiveCombat.sim.openRest}
      onClick={onSimulate}
      className="btn"
    >
      <DiceFiveIcon size={18} />
      <span className="pane-md:inline hidden">{esLiveCombat.sim.open}</span>
    </button>
    <button
      type="button"
      aria-label={t.reinforce}
      onClick={() => window.dispatchEvent(new Event(REINFORCE))}
      className="btn"
    >
      <UserPlusIcon size={18} />
      <span className="hidden @min-[60rem]/panel:inline">{t.reinforce}</span>
    </button>
    <button
      type="button"
      aria-label={t.finishFight}
      onClick={() => live.commit(did.finish, (f) => finish(f))}
      className="btn"
    >
      <FlagIcon size={18} />
      <span className="pane-md:inline hidden">{t.finish}</span>
    </button>
  </>
);

function FightDesk({
  worldSlug,
  desk,
  live,
  fight,
}: {
  worldSlug: string;
  desk: CombatDesk;
  live: LiveCombat;
  fight: Fight;
}) {
  const { commit, undo } = live;
  const root = useRef<HTMLDivElement>(null);
  const amountBox = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [amount, setAmount] = useState("");
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  /** En una pantalla angosta: el panel del turno tapa la lista. */
  const [turnOpen, setTurnOpen] = useState(false);
  const [reinforcing, setReinforcing] = useState(false);
  /** La nota a medio escribir: se guarda sola al pasar el turno. */
  const [draft, setDraft] = useState("");
  const closeMenu = () => setMenu(null);

  // Los que ya no están (deshacer, sacar) dejan de estar elegidos
  const picked = chosen.filter((id) => get(fight, id));
  const names = (ids: string[]) => {
    const all = ids.flatMap((id) => {
      const c = get(fight, id);
      return c ? [nameOf(fight, c)] : [];
    });
    return all.length > 2 ? did.several(all.length) : list(all);
  };
  const pick = (id: string) => {
    const next = picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id];
    setChosen(next);
    // En celular no: el teclado taparía la lista mientras elige a varios
    if (next.length > 0 && window.matchMedia("(pointer: fine)").matches)
      requestAnimationFrame(() => amountBox.current?.focus());
  };
  const none = () => {
    setChosen([]);
    setAmount("");
  };
  const change = (sign: 1 | -1) => {
    const value = whole(amount);
    if (picked.length === 0) return;
    if (!value) return amountBox.current?.focus();
    commit((sign < 0 ? did.hurt : did.heal)(value, names(picked)), (f) =>
      changeHp(f, picked, sign * value),
    );
    none();
    amountBox.current?.blur();
  };
  const pass = (undoName?: string, before?: (f: Fight) => void) => {
    const c = get(fight, fight.turn);
    commit(undoName ?? did.pass(c ? nameOf(fight, c) : ""), (f) => {
      addNote(f, draft);
      before?.(f);
      passTurn(f);
    });
    setDraft("");
    none();
    setTurnOpen(false);
  };

  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    // Solo si se está en esta pantalla: puede haber otra abierta al lado
    if (target !== document.body && !root.current?.contains(target)) return;
    if (event.altKey || menu || reinforcing || document.querySelector("dialog[open]")) return;
    const key = event.key.toLowerCase();
    const inAmount = target === amountBox.current;
    const writing =
      target.matches("input:not([type=checkbox]), select, textarea") || target.isContentEditable;
    const run = (action: () => void) => {
      event.preventDefault();
      action();
    };
    if (event.key === "Enter" && inAmount) return run(() => change(event.shiftKey ? 1 : -1));
    if (event.key === "Escape") {
      if (writing && !inAmount) return target.blur();
      if (fight.attack) return run(() => dropAttack(fight, commit));
      if (picked.length > 0) return run(none);
      return;
    }
    if (writing && !inAmount) return;
    if (event.ctrlKey || event.metaKey) {
      if (key === "z" && !event.shiftKey) run(() => void undo());
      return;
    }
    if (event.repeat) return;
    if (key === "n") return run(() => pass());
    if (key === "z") return run(() => void undo());
    if (key === "d" && picked.length > 0) return run(() => change(-1));
    if (key === "c" && picked.length > 0) return run(() => change(1));
    if (key === "a" && !fight.attack) {
      const c = get(fight, fight.turn);
      const best = c && bestAttack(c);
      if (c && best) run(() => commit(null, (f) => void newAttack(f, c.id, best)));
      return;
    }
    if (/^[1-9]$/.test(key) && !inAmount) {
      const id = fight.order.filter((one) => isUp(get(fight, one)))[Number(key) - 1];
      if (id) run(() => pick(id));
    }
  };
  const latestKey = useLatest(onKey);
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latestKey.current(event);
    const open = () => setReinforcing(true);
    document.addEventListener("keydown", listen);
    window.addEventListener(REINFORCE, open);
    return () => {
      document.removeEventListener("keydown", listen);
      window.removeEventListener(REINFORCE, open);
    };
  }, [latestKey]);

  const current = get(fight, fight.turn);
  const showTurn = turnOpen || !!fight.attack;
  const column = "pane-desk:h-[max(24rem,calc(100dvh-11.75rem))] min-w-0";
  const next = (className: string) => (
    <button
      type="button"
      onClick={() => pass()}
      title={t.nextHint}
      className={`btn btn-lg h-12! w-full text-[17px] font-bold ${fight.attack ? "" : "btn-primary"} ${className}`}
    >
      {t.next}
      <ArrowRightIcon size={20} />
    </button>
  );

  return (
    <div
      ref={root}
      className="pane-desk:grid-cols-[minmax(0,1fr)_minmax(17rem,22rem)] grid grid-cols-[minmax(0,1fr)] items-start gap-2"
    >
      <aside
        aria-label={t.turnOf}
        className={`wiki-glass pane-desk:order-last flex flex-col overflow-hidden ${column}`}
      >
        <button
          type="button"
          aria-expanded={showTurn}
          onClick={() => {
            if (fight.attack) dropAttack(fight, commit);
            setTurnOpen(!showTurn);
          }}
          className="pane-desk:hidden flex min-h-14 w-full items-center gap-2.5 px-2.5 py-2 text-left"
        >
          {current && <Avatar of={current} />}
          <span className="min-w-0 flex-1">
            <small className="text-wiki-muted block text-xs leading-tight">{t.turnOf}</small>
            <b className="block truncate text-lg leading-tight">
              {current && nameOf(fight, current)}
            </b>
          </span>
          <span className="text-wiki-link px-2 text-sm font-bold">
            {showTurn ? t.close : t.openTurn}
          </span>
        </button>
        <div
          key={fight.turn}
          className={`pane-desk:block pane-desk:min-h-0 pane-desk:flex-1 pane-desk:overflow-y-auto p-3 md:p-4 ${showTurn ? "" : "hidden"}`}
        >
          <TurnPanel fight={fight} commit={commit} onMenu={setMenu} onPass={pass} />
          <div className="mt-4">
            <TurnNotes fight={fight} commit={commit} draft={draft} onDraft={setDraft} />
          </div>
        </div>
        <div className="border-wiki-line pane-desk:block hidden border-t p-2.5">{next("")}</div>
      </aside>
      <section
        className={`wiki-glass pane-desk:flex flex-col ${showTurn ? "hidden" : "flex"} ${column}`}
      >
        <div className="pane-desk:min-h-0 pane-desk:flex-1 pane-desk:overflow-y-auto p-1 md:p-2">
          <FightList
            fight={fight}
            commit={commit}
            picked={picked}
            onPick={pick}
            onMenu={setMenu}
            onFinish={() => commit(did.finish, (f) => finish(f))}
          />
        </div>
        <div className="border-wiki-line bg-wiki-canvas pane-desk:static sticky -bottom-8 z-20 flex flex-col gap-2 rounded-b-[var(--wiki-radius-panel)] border-t p-2">
          {picked.length === 0 ? (
            <p className="text-wiki-muted flex min-h-11 items-center px-1 text-sm">{t.pick}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="pane-md:basis-0 flex min-w-0 flex-1 basis-full items-center gap-1">
                <b className="min-w-0 truncate pl-1">
                  {picked.length > 1 ? t.picked(picked.length) : names(picked)}
                </b>
                <IconButton icon={XIcon} label={t.pickNone} small iconSize={16} onClick={none} />
              </span>
              <input
                ref={amountBox}
                value={amount}
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                aria-label={t.howMuch}
                onChange={(event) => setAmount(digits(event.target.value))}
                className={`${inputClass} pane-md:max-w-21 min-w-14 flex-1 text-center text-xl! font-bold md:h-11`}
              />
              <button
                type="button"
                onClick={() => change(-1)}
                className="btn btn-danger h-11 max-md:flex-1"
              >
                {t.hurt}
              </button>
              <button
                type="button"
                onClick={() => change(1)}
                className="btn text-wiki-success h-11 border-[color-mix(in_srgb,var(--wiki-success)_45%,transparent)] max-md:flex-1"
              >
                {t.heal}
              </button>
              <button
                type="button"
                onClick={(event) => setMenu({ kind: "state", anchor: event.currentTarget })}
                className="btn h-11 max-md:flex-1"
              >
                {t.state}
              </button>
            </div>
          )}
          {next("pane-desk:hidden")}
        </div>
      </section>

      {menu && (
        <Popover
          key={menu.kind + ("id" in menu ? menu.id : "")}
          anchor={menu.anchor}
          label={menu.kind === "state" ? t.state : esLiveCombat.title}
          onClose={closeMenu}
        >
          {menu.kind === "fighter" && (
            <FighterMenu fight={fight} commit={commit} onClose={closeMenu} id={menu.id} />
          )}
          {menu.kind === "effect" && (
            <EffectMenu
              fight={fight}
              commit={commit}
              onClose={closeMenu}
              id={menu.id}
              effect={menu.effect}
            />
          )}
          {menu.kind === "cover" && <CoverMenu fight={fight} commit={commit} onClose={closeMenu} />}
          {menu.kind === "state" && (
            <StateMenu
              fight={fight}
              commit={commit}
              ids={picked}
              who={names(picked)}
              onClose={() => {
                closeMenu();
                none();
              }}
            />
          )}
        </Popover>
      )}
      {reinforcing && (
        <Reinforce
          worldSlug={worldSlug}
          desk={desk}
          live={live}
          fight={fight}
          onClose={() => setReinforcing(false)}
        />
      )}
    </div>
  );
}

/** Sumar a alguien a mitad de la pelea. */
function Reinforce({
  worldSlug,
  desk,
  live,
  fight,
  onClose,
}: {
  worldSlug: string;
  desk: CombatDesk;
  live: LiveCombat;
  fight: Fight;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [hidden, setHidden] = useState(false);
  const [entered, setEntered] = useState("");
  useEffect(() => {
    const node = dialog.current;
    if (!node?.open) node?.showModal();
    return () => node?.close();
  }, []);

  const add = (incoming: Incoming[]) => {
    const total = incoming.reduce((sum, one) => sum + one.count, 0);
    if (fight.people.length + total > MAX_FIGHTERS) return setEntered(esLiveCombat.setup.tooMany);
    const who = list(incoming.map((one) => one.fighter.name));
    let round = 0;
    live.commit(did.arrived(who), (f) => {
      for (const { fighter, count } of incoming)
        for (let i = 0; i < count; i += 1)
          round = reinforce(f, makeFighter({ ...fighter, side: "enemy", hidden }));
    });
    setEntered(esLiveCombat.reinforce.entered(who, round));
  };

  return createPortal(
    <dialog
      ref={dialog}
      aria-label={esLiveCombat.reinforce.title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="wiki-float bg-wiki-canvas text-wiki-text m-2 ml-auto h-[calc(100dvh-1rem)] max-h-none w-[min(33rem,calc(100vw-1rem))] max-w-none p-0 backdrop:bg-black/60"
    >
      <div className="flex h-full flex-col">
        <div className="border-wiki-line flex shrink-0 items-center gap-3 border-b py-1.5 pr-1.5 pl-4">
          <h2 className="min-w-0 flex-1 text-lg font-bold">{esLiveCombat.reinforce.title}</h2>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={hidden}
              onChange={(event) => setHidden(event.target.checked)}
              className="accent-wiki-accent size-4.5"
            />
            {esLiveCombat.reinforce.hidden}
          </label>
          <IconButton icon={XIcon} label={t.close} onClick={onClose} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {entered && (
            <Note icon={CheckIcon} tone="ok" live>
              <span className="min-w-0 flex-1">{entered}</span>
            </Note>
          )}
          <Catalog
            worldSlug={worldSlug}
            lib={desk.lib}
            saved={desk.saved}
            roster={desk.roster}
            onAdd={add}
            autoFocus
          />
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
