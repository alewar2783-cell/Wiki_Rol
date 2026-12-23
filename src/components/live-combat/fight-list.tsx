"use client";

import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from "react";
import { ClockCounterClockwiseIcon } from "@/components/icons/clock-counter-clockwise";
import { DotsSixVerticalIcon } from "@/components/icons/dots-six-vertical";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FlagIcon } from "@/components/icons/flag";
import { XIcon } from "@/components/icons/x";
import { IconButton } from "@/components/shell/ui";
import { esLiveCombat } from "@/i18n/live-combat";
import {
  activeEffects,
  get,
  isUp,
  lower,
  moveTo,
  nameOf,
  roundsLeft,
  setHidden,
  undoClosing,
  wordOf,
} from "@/lib/live-combat/fight";
import type { Fight, Fighter } from "@/lib/live-combat/types";
import { Avatar, Bar, list, Note, SectionTitle } from "./parts";
import type { Commit } from "./use-live-combat";

const { desk: t, did } = esLiveCombat;

export type OpenMenu =
  | { kind: "fighter"; id: string; anchor: HTMLElement }
  | { kind: "effect"; id: string; effect: string; anchor: HTMLElement }
  | { kind: "state"; anchor: HTMLElement }
  | { kind: "cover"; anchor: HTMLElement };

/** El orden de la pelea. Tocar a uno (o a varios) los elige para la barra rápida. */
export function FightList({
  fight,
  commit,
  picked,
  onPick,
  onMenu,
  onFinish,
}: {
  fight: Fight;
  commit: Commit;
  picked: readonly string[];
  onPick: (id: string) => void;
  onMenu: (menu: OpenMenu) => void;
  onFinish: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const everyone = fight.order.flatMap((id) => get(fight, id) ?? []);
  const standing = everyone.filter(isUp);
  const gone = everyone.filter((c) => !isUp(c));
  const enemies = standing.some((c) => c.side === "enemy");
  const party = standing.some((c) => c.side === "party");

  // El que tiene el turno siempre a la vista
  useEffect(() => {
    root.current
      ?.querySelector(`[data-row="${CSS.escape(fight.turn ?? "")}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [fight.turn]);

  const drag = (event: ReactPointerEvent<HTMLElement>, id: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const rows = [...(root.current?.querySelectorAll<HTMLElement>("[data-standing]") ?? [])];
    const own = rows.find((row) => row.dataset.row === id);
    if (!own) return;
    const others = rows.filter((row) => row !== own);
    const from = event.clientY;
    let to: number | null = null;
    const clear = () => {
      for (const row of rows) delete row.dataset.drop;
    };
    own.dataset.dragging = "";
    const move = (next: PointerEvent) => {
      own.style.transform = `translateY(${next.clientY - from}px)`;
      const at = others.findIndex((row) => {
        const box = row.getBoundingClientRect();
        return next.clientY < box.top + box.height / 2;
      });
      to = at < 0 ? others.length : at;
      clear();
      const mark = others[to];
      if (mark) mark.dataset.drop = "before";
      else if (others.at(-1)) others.at(-1)!.dataset.drop = "after";
    };
    const end = (last: PointerEvent) => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", end);
      document.removeEventListener("pointercancel", end);
      own.style.transform = "";
      delete own.dataset.dragging;
      clear();
      const target = to;
      if (last.type === "pointerup" && target !== null && target !== rows.indexOf(own))
        commit(did.order, (f) => moveTo(f, id, target));
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", end);
    document.addEventListener("pointercancel", end);
  };

  const row = (c: Fighter) => (
    <Row
      key={c.id}
      fight={fight}
      c={c}
      picked={picked.includes(c.id)}
      onPick={() => onPick(c.id)}
      onMenu={onMenu}
      onHide={() => {
        const name = nameOf(fight, c);
        commit(c.hidden ? did.show(name) : did.hide(name), (f) => setHidden(f, c.id, !c.hidden));
      }}
      onDrag={(event) => drag(event, c.id)}
    />
  );

  return (
    <div ref={root} className="@container/list flex flex-col gap-1">
      <Closing fight={fight} commit={commit} />
      {(!enemies || !party) && (
        <Note icon={FlagIcon} tone="ok">
          <b className="min-w-0 flex-1">{enemies ? t.partyDown : t.noEnemiesLeft}</b>
          <button type="button" onClick={onFinish} className="btn btn-sm">
            {t.finishFight}
          </button>
        </Note>
      )}
      <ul aria-label={t.list} className="flex flex-col gap-0.5">
        {standing.map(row)}
      </ul>
      {gone.length > 0 && (
        <>
          <SectionTitle className="mt-2 px-2">{t.out}</SectionTitle>
          <ul aria-label={t.out} className="flex flex-col gap-0.5">
            {gone.map(row)}
          </ul>
        </>
      )}
    </div>
  );
}

function Row({
  fight,
  c,
  picked,
  onPick,
  onMenu,
  onHide,
  onDrag,
}: {
  fight: Fight;
  c: Fighter;
  picked: boolean;
  onPick: () => void;
  onMenu: (menu: OpenMenu) => void;
  onHide: () => void;
  onDrag: (event: ReactPointerEvent<HTMLElement>) => void;
}) {
  const name = nameOf(fight, c);
  const turn = fight.turn === c.id;
  const up = isUp(c);
  const showing = [
    c.show.hp === "numbers" ? t.showingNumbers : c.show.hp === "words" ? t.showingWords : "",
    c.show.effects ? t.showingEffects : "",
  ].filter(Boolean);
  const effects = activeEffects(c, fight.round);
  return (
    <li
      data-row={c.id}
      data-standing={up ? "" : undefined}
      aria-current={turn || undefined}
      className={`data-dragging:bg-wiki-canvas relative flex items-center gap-1 rounded-xl border px-1 data-dragging:z-10 data-dragging:border-(--wiki-focus) before:absolute before:inset-x-2 before:hidden before:h-0.5 before:bg-(--wiki-focus) data-[drop=after]:before:-bottom-0.5 data-[drop=after]:before:block data-[drop=before]:before:-top-0.5 data-[drop=before]:before:block ${
        picked
          ? "border-(--wiki-focus) bg-[color-mix(in_srgb,var(--wiki-focus)_16%,transparent)]"
          : turn
            ? "border-wiki-accent bg-wiki-accent-tint"
            : "hover:bg-wiki-hover border-transparent"
      } ${turn ? "py-1.5" : "py-0.5"} ${up ? "" : "opacity-60"}`}
    >
      {up && (
        <span className="text-wiki-muted @min-[24rem]/list:flex hidden w-12 shrink-0 items-center gap-0.5 text-sm">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden
            title={t.drag}
            onPointerDown={onDrag}
            className="grid h-9 w-5.5 cursor-grab touch-none place-items-center opacity-55 hover:opacity-100"
          >
            <DotsSixVerticalIcon size={16} />
          </button>
          <b title={t.initiative} className="tabular-nums">
            {c.init}
          </b>
        </span>
      )}
      <div className="min-w-0 flex-1">
        <button
          type="button"
          aria-pressed={picked}
          onClick={onPick}
          className="@min-[35rem]/list:grid-cols-[auto_minmax(0,1fr)_minmax(8.5rem,12rem)] grid min-h-12 w-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 px-1 text-left"
        >
          <Avatar
            of={c}
            className={`@min-[35rem]/list:row-span-1 row-span-2 ${c.hidden ? "opacity-60" : ""}`}
          />
          <span className="@min-[35rem]/list:self-center flex min-w-0 flex-wrap items-baseline gap-x-2 self-end leading-tight">
            <b
              className={`${turn ? "text-lg" : ""} ${c.hidden ? "text-wiki-gm" : ""} wrap-anywhere`}
            >
              {name}
            </b>
            {turn && <span className="text-wiki-accent text-xs font-bold">{t.theirTurn}</span>}
            {c.alias && <small className="text-wiki-muted text-xs">{t.theySee(c.alias)}</small>}
            {!c.pj && !c.hidden && showing.length > 0 && (
              <small className="text-wiki-muted text-xs">{t.showing(list(showing))}</small>
            )}
            {!up && <small className="text-wiki-muted text-xs">{wordOf(c)}</small>}
          </span>
          <span className="@min-[35rem]/list:self-center flex min-w-0 items-center gap-2.5 self-start">
            <Bar now={c.hp} max={c.hpMax} />
            <b className="min-w-15 text-right text-[17px] whitespace-nowrap tabular-nums">
              {c.hp}
              <small className="text-wiki-muted text-xs font-semibold"> / {c.hpMax}</small>
            </b>
          </span>
        </button>
        {effects.length > 0 && (
          <span className="flex flex-wrap gap-1 pb-1.5 pl-13">
            {effects.map((effect) => {
              const left = roundsLeft(effect, fight.round);
              return (
                <button
                  key={effect.name}
                  type="button"
                  title={effect.damage ? t.drains(effect.damage) : undefined}
                  onClick={(event) =>
                    onMenu({
                      kind: "effect",
                      id: c.id,
                      effect: effect.name,
                      anchor: event.currentTarget,
                    })
                  }
                  className="text-wiki-danger flex min-h-11 items-center md:min-h-0"
                >
                  <span className="flex min-h-6.5 items-center rounded-full bg-[color-mix(in_srgb,var(--wiki-danger)_14%,transparent)] px-2.5 text-xs font-bold hover:bg-[color-mix(in_srgb,var(--wiki-danger)_26%,transparent)]">
                    {effect.name}
                    {left !== null && ` ${left}`}
                  </span>
                </button>
              );
            })}
          </span>
        )}
      </div>
      {c.pj ? (
        <span className="@min-[24rem]/list:block hidden w-9 shrink-0" />
      ) : (
        <IconButton
          icon={c.hidden ? EyeSlashIcon : EyeIcon}
          label={c.hidden ? t.showTo(name) : t.hideFrom(name)}
          onClick={onHide}
          className={c.hidden ? "text-wiki-gm! bg-wiki-gm-tint" : ""}
        />
      )}
      <button
        type="button"
        aria-label={t.more(name)}
        title={t.more(name)}
        onClick={(event) => onMenu({ kind: "fighter", id: c.id, anchor: event.currentTarget })}
        className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki grid size-11 shrink-0 place-items-center md:size-9"
      >
        <DotsThreeIcon size={20} />
      </button>
    </li>
  );
}

/** Lo que hizo solo el cierre de la ronda, por si el GM no está de acuerdo. */
function Closing({ fight, commit }: { fight: Fight; commit: Commit }) {
  const { closing } = fight;
  if (!closing || closing.ended.length + closing.damages.length === 0) return null;
  const name = (id: string) => {
    const c = get(fight, id);
    return c ? nameOf(fight, c) : "";
  };
  return (
    <Note icon={ClockCounterClockwiseIcon} live>
      <div className="min-w-0 flex-1 basis-60">
        {closing.ended.length > 0 && (
          <p>
            <b>{t.ended}</b>{" "}
            {list(closing.ended.map((one) => t.endedOf(lower(one.name), name(one.id))))}.
          </p>
        )}
        {closing.damages.length > 0 && (
          <p>
            <b>{t.drained}</b>{" "}
            {list(
              closing.damages.map((one) =>
                t.drainedOf(name(one.id), one.amount, lower(one.name), one.fell),
              ),
            )}
            .
          </p>
        )}
      </div>
      {closing.damages.length > 0 && (
        <button
          type="button"
          onClick={() => commit(did.giveBack, undoClosing)}
          className="btn btn-sm"
        >
          {t.giveBack}
        </button>
      )}
      <IconButton
        icon={XIcon}
        label={t.closeNotice}
        small
        iconSize={16}
        onClick={() =>
          commit(null, (f) => {
            f.closing = null;
          })
        }
      />
    </Note>
  );
}
