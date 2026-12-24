"use client";

import { useState } from "react";
import { inputClass, selectClass, Segmented } from "@/components/bestiary/ui";
import { ArrowDownIcon } from "@/components/icons/arrow-down";
import { ArrowRightIcon } from "@/components/icons/arrow-right";
import { ArrowUUpLeftIcon } from "@/components/icons/arrow-u-up-left";
import { ArrowUpIcon } from "@/components/icons/arrow-up";
import { ArrowsLeftRightIcon } from "@/components/icons/arrows-left-right";
import { CheckIcon } from "@/components/icons/check";
import { CheckSquareIcon } from "@/components/icons/check-square";
import { FlagIcon } from "@/components/icons/flag";
import { FootprintsIcon } from "@/components/icons/footprints";
import { PersonArmsSpreadIcon } from "@/components/icons/person-arms-spread";
import { ShieldChevronIcon } from "@/components/icons/shield-chevron";
import { SquareIcon } from "@/components/icons/square";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { MenuSeparator } from "@/components/shell/ui";
import { esLiveCombat } from "@/i18n/live-combat";
import { effectParts } from "@/lib/combat/log-text";
import { coverWith, evaluate } from "@/lib/live-combat/attack";
import {
  activeEffects,
  changeRounds,
  get,
  giveTurn,
  isUp,
  lower,
  moveTo,
  nameOf,
  publicName,
  putEffect,
  removeEffect,
  removeFighter,
  roundsLeft,
  setAlias,
  setShown,
  setStatus,
} from "@/lib/live-combat/fight";
import type { Fight, Fighter } from "@/lib/live-combat/types";
import { Count, digits, list, MenuRow, whole } from "./parts";
import type { Commit } from "./use-live-combat";

const { menu: t, did, count, states } = esLiveCombat;

type Props = { fight: Fight; commit: Commit; onClose: () => void };

/** Los tres puntitos de cada uno. */
export function FighterMenu({ fight, commit, onClose, id }: Props & { id: string }) {
  const c = get(fight, id);
  if (!c) return null;
  const name = nameOf(fight, c);
  const run = (undo: string, change: (f: Fight) => void) => {
    commit(undo, change);
    onClose();
  };
  const move = (by: 1 | -1) => {
    const standing = fight.order.filter((one) => isUp(get(fight, one)));
    const to = standing.indexOf(id) + by;
    if (to >= 0 && to < standing.length) run(did.order, (f) => moveTo(f, id, to));
    else onClose();
  };
  const status = (next: Fighter["status"], word: string) =>
    run(did.status(name, lower(word)), (f) => setStatus(f, id, next));

  return (
    <>
      {!c.pj && (
        <>
          <div className="flex flex-col gap-2.5 px-2 pt-1.5 pb-1">
            <AliasField
              value={c.alias}
              placeholder={publicName(fight, { ...c, alias: "" })}
              onSave={(alias) => commit(did.alias, (f) => setAlias(f, id, alias))}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-wiki-soft text-[13px] font-semibold">{t.showHp}</span>
              <Segmented
                label={t.showHp}
                value={c.show.hp}
                options={[
                  ["", t.no],
                  ["words", t.words],
                  ["numbers", t.numbers],
                ]}
                onChange={(hp) => commit(did.seen(name), (f) => setShown(f, id, { hp }))}
              />
            </div>
          </div>
          <MenuRow
            icon={c.show.effects ? CheckSquareIcon : SquareIcon}
            pressed={c.show.effects}
            onClick={() =>
              commit(did.seen(name), (f) => setShown(f, id, { effects: !c.show.effects }))
            }
          >
            {t.showEffects}
          </MenuRow>
          <MenuSeparator />
        </>
      )}
      {isUp(c) && (
        <>
          <MenuRow icon={ArrowUpIcon} onClick={() => move(-1)}>
            {t.up}
          </MenuRow>
          <MenuRow icon={ArrowDownIcon} onClick={() => move(1)}>
            {t.down}
          </MenuRow>
          {fight.turn !== id && (
            <MenuRow
              icon={ArrowRightIcon}
              onClick={() => run(did.giveTurn(name), (f) => giveTurn(f, id))}
            >
              {t.giveTurn}
            </MenuRow>
          )}
        </>
      )}
      <MenuRow
        icon={c.far ? CheckIcon : ShieldChevronIcon}
        pressed={c.far}
        onClick={() =>
          run(did.far, (f) => {
            const one = get(f, id);
            if (one) one.far = !one.far;
            evaluate(f);
          })
        }
      >
        {t.far}
      </MenuRow>
      <MenuSeparator />
      {isUp(c) ? (
        <>
          <MenuRow icon={FootprintsIcon} onClick={() => status("fled", t.fled)}>
            {t.fled}
          </MenuRow>
          <MenuRow icon={FlagIcon} onClick={() => status("yielded", t.yielded)}>
            {t.yielded}
          </MenuRow>
          <MenuRow icon={XIcon} onClick={() => status("out", t.out)}>
            {t.out}
          </MenuRow>
        </>
      ) : (
        <MenuRow
          icon={ArrowUUpLeftIcon}
          onClick={() =>
            run(did.back(name), (f) => {
              const one = get(f, id);
              if (one && one.hp < 1) one.hp = 1;
              setStatus(f, id, "in");
            })
          }
        >
          {t.back}
        </MenuRow>
      )}
      {!c.pj && (
        <>
          <MenuRow
            icon={ArrowsLeftRightIcon}
            onClick={() =>
              run(did.side, (f) => {
                const one = get(f, id);
                if (one) one.side = one.side === "party" ? "enemy" : "party";
              })
            }
          >
            {c.side === "party" ? t.toEnemy : t.toParty}
          </MenuRow>
          <MenuRow
            icon={TrashIcon}
            danger
            onClick={() => run(did.out(name), (f) => removeFighter(f, id))}
          >
            {t.removeFighter}
          </MenuRow>
        </>
      )}
    </>
  );
}

function AliasField({
  value,
  placeholder,
  onSave,
}: {
  value: string;
  placeholder: string;
  onSave: (alias: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const save = () => {
    if (draft.trim() !== value) onSave(draft.trim());
  };
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-wiki-soft text-[13px] font-semibold">{t.alias}</span>
      <input
        value={draft}
        maxLength={60}
        placeholder={placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className={inputClass}
      />
    </label>
  );
}

/** Los estados de fábrica: cuántas rondas duran y cuánto sacan al cerrar cada una. */
const STATES: { name: string; rounds: number | null; damage: number }[] = [
  { name: states.stunned, rounds: 1, damage: 0 },
  { name: states.bleeding, rounds: 3, damage: 3 },
  { name: states.poison, rounds: 3, damage: 3 },
  { name: states.burn, rounds: 2, damage: 4 },
  { name: states.held, rounds: 2, damage: 0 },
  { name: states.blind, rounds: 2, damage: 0 },
  { name: states.scared, rounds: 2, damage: 0 },
  { name: states.concentrated, rounds: null, damage: 0 },
  { name: states.broken, rounds: null, damage: 0 },
];

/** Poner un estado a los elegidos. */
export function StateMenu({
  fight,
  commit,
  onClose,
  ids,
  who,
}: Props & { ids: string[]; who: string }) {
  // Quién lo causó: si no se elige otro, el personaje que tiene el turno
  const [cause, setCause] = useState(() => get(fight, fight.turn)?.pj ?? "");
  const [name, setName] = useState("");
  const [rounds, setRounds] = useState("");
  const party = fight.people.filter((c) => c.pj);
  const put = (state: { name: string; damage: number }, lasts: number | null) => {
    commit(did.put(lower(state.name), who), (f) =>
      putEffect(f, ids, state, lasts, cause || undefined),
    );
    onClose();
  };
  return (
    <>
      {party.length > 0 && ids.some((id) => !get(fight, id)?.pj) && (
        <label className="flex flex-col gap-1.5 px-2 pt-1.5 pb-2">
          <span className="text-wiki-soft text-[13px] font-semibold">{t.causedBy}</span>
          <select
            value={cause}
            onChange={(event) => setCause(event.target.value)}
            className={selectClass}
          >
            <option value="">{t.nobody}</option>
            {party.map((c) => (
              <option key={c.id} value={c.pj ?? ""}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {STATES.map((state) => (
        <MenuRow
          key={state.name}
          end={
            (state.rounds === null ? t.untilRemoved : count.rounds(state.rounds)) +
            (state.damage ? ` · −${state.damage}` : "")
          }
          onClick={() => put(state, state.rounds)}
        >
          {state.name}
        </MenuRow>
      ))}
      <MenuSeparator />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const text = name.trim();
          if (text)
            put(
              { name: text.charAt(0).toUpperCase() + text.slice(1), damage: 0 },
              whole(rounds) || null,
            );
        }}
        className="grid grid-cols-[minmax(0,1fr)_5rem_auto] gap-1 p-1"
      >
        <input
          value={name}
          maxLength={40}
          onChange={(event) => setName(event.target.value)}
          placeholder={t.other}
          aria-label={t.other}
          className={inputClass}
        />
        <input
          value={rounds}
          inputMode="numeric"
          onChange={(event) => setRounds(digits(event.target.value).slice(0, 2))}
          placeholder={t.rounds}
          aria-label={t.roundsHint}
          title={t.roundsHint}
          className={`${inputClass} px-1.5! text-center`}
        />
        <button type="submit" className="btn max-md:h-11">
          {t.put}
        </button>
      </form>
    </>
  );
}

/** Tocar un estado: cuánto le queda y quitarlo. */
export function EffectMenu({
  fight,
  commit,
  onClose,
  id,
  effect: effectName,
}: Props & { id: string; effect: string }) {
  const c = get(fight, id);
  const effect = c && activeEffects(c, fight.round).find((one) => one.name === effectName);
  if (!c || !effect) return null;
  const left = roundsLeft(effect, fight.round);
  const causes = fight.people.filter((one) => one.pj && one.pj in effect.causes);
  return (
    <>
      <p className="px-2.5 pt-1.5 pb-1">
        <b>{esLiveCombat.desk.effectOf(effect.name, nameOf(fight, c))}</b>
        {effect.mods && effect.mods.length > 0 && (
          <span className="text-wiki-muted block text-sm">
            {t.changes(effectParts(effect.mods, null).join(", "))}
          </span>
        )}
        {causes.length > 0 && (
          <span className="text-wiki-muted block text-sm">
            {t.caused(list(causes.map((one) => one.name)))}
          </span>
        )}
      </p>
      {left === null ? (
        <p className="text-wiki-muted px-2.5 pb-1 text-sm">{t.untilRemovedLong}</p>
      ) : (
        <div className="flex items-center gap-2 px-2.5 py-1">
          <span className="flex-1 text-sm">{t.roundsLeft}</span>
          <Count
            value={left}
            label={t.roundsLeft}
            onStep={(by) => {
              commit(did.rounds(lower(effect.name)), (f) => changeRounds(f, id, effect.name, by));
              if (left + by < 1) onClose();
            }}
          />
        </div>
      )}
      <MenuRow
        icon={XIcon}
        onClick={() => {
          commit(did.remove(lower(effect.name)), (f) => removeEffect(f, id, effect.name));
          onClose();
        }}
      >
        {t.remove}
      </MenuRow>
    </>
  );
}

/** «Se interpone otro»: quién se pone delante del golpe. */
export function CoverMenu({ fight, commit, onClose }: Props) {
  const a = fight.attack;
  const target = get(fight, a?.target);
  if (!a || !target) return null;
  return (
    <>
      <p className="text-wiki-muted px-2.5 pt-1.5 pb-1 text-sm">
        {esLiveCombat.desk.coverHint(a.speed)}
      </p>
      {coverers(fight).map((c) => (
        <MenuRow
          key={c.id}
          icon={PersonArmsSpreadIcon}
          end={c.stats.v}
          onClick={() => {
            commit(null, (f) => coverWith(f, c.id));
            onClose();
          }}
        >
          {nameOf(fight, c)}
        </MenuRow>
      ))}
    </>
  );
}
export const coverers = (fight: Fight) => {
  const target = get(fight, fight.attack?.target);
  return fight.people.filter(
    (c) => target && c.side === target.side && c.id !== target.id && isUp(c),
  );
};
