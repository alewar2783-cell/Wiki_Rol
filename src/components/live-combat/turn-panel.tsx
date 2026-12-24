"use client";

import { type ReactNode, useState } from "react";
import { newSeed } from "@/components/combat/run-state";
import { BellIcon } from "@/components/icons/bell";
import { CheckIcon } from "@/components/icons/check";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { PersonArmsSpreadIcon } from "@/components/icons/person-arms-spread";
import { XIcon } from "@/components/icons/x";
import { IconButton } from "@/components/shell/ui";
import { ATTACK_STATS, type Defense } from "@/engines/combat/types";
import { esLiveCombat } from "@/i18n/live-combat";
import {
  abilityAttack,
  aimAt,
  applyAttack,
  breakTie,
  defend,
  defenseOptions,
  defenseStat,
  dropProposal,
  evaluate,
  isTied,
  newAttack,
  powerOf,
  reactionOf,
  rollAttack,
  takeProposal,
} from "@/lib/live-combat/attack";
import {
  alreadyPaid,
  attacksOf,
  bestAttack,
  get,
  isUp,
  lower,
  nameOf,
  nextTurn,
  spend,
} from "@/lib/live-combat/fight";
import { applyOutcome, playTurn, type PlayedTurn } from "@/lib/live-combat/simulate";
import type { Attack, Fight, Fighter } from "@/lib/live-combat/types";
import type { OpenMenu } from "./fight-list";
import { ATTACK_ICONS, DEFENSE_ICONS, speedLabel } from "./kinds";
import { Avatar, DiceBox, list, Note, NumberBox, SectionTitle } from "./parts";
import { coverers } from "./row-menu";
import { OutcomeRows, TurnLog, withHp } from "./simulation";
import type { Commit } from "./use-live-combat";

const { desk: t, did } = esLiveCombat;
const DEFENSES: Defense[] = ["dodge", "block", "deflect", "counter"];
const decimal = (value: number) => String(Math.round(value * 100) / 100).replace(".", ",");

type Props = {
  fight: Fight;
  commit: Commit;
  onMenu: (menu: OpenMenu) => void;
  /** Pasa el turno; antes, hace ese cambio en el mismo paso de «Deshacer». */
  onPass: (undo: string, before: (f: Fight) => void) => void;
};

/** Quién tiene el turno y, si ataca, el ataque paso a paso. */
export function TurnPanel(props: Props) {
  const { fight, commit } = props;
  const c = get(fight, fight.turn);
  const { proposal } = fight;
  if (!c) return null;
  const target = get(fight, proposal?.targetId);
  return (
    <div className="flex flex-col gap-3">
      {proposal && (
        <Note icon={BellIcon} tone="focus" live>
          <p className="min-w-0 flex-1">
            <b>{t.proposal(fight.people.find((one) => one.pj === proposal.pj)?.name ?? "")}</b>.{" "}
            {t.proposalText(
              target ? nameOf(fight, target) : t.someoneGone,
              lower(proposal.label),
              proposal.speed,
              proposal.damage,
            )}
          </p>
          <div className="flex w-full flex-wrap items-center gap-1">
            {fight.attack ? (
              <span className="text-wiki-muted flex-1 text-[13px]">{t.solveLater}</span>
            ) : (
              <button
                type="button"
                onClick={() => commit(null, takeProposal)}
                className="btn btn-sm"
              >
                {t.solve}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                commit(null, (f) => {
                  if (f.proposal) dropProposal(f);
                })
              }
              className="btn btn-sm btn-quiet"
            >
              {t.skip}
            </button>
          </div>
        </Note>
      )}
      {fight.attack ? <AttackSteps {...props} a={fight.attack} /> : <TurnOf {...props} c={c} />}
    </div>
  );
}

const bigButton =
  "btn h-auto min-h-12 min-w-0 justify-start gap-3 px-3 py-1.5 text-left whitespace-normal";

/** Lo que la app haría en este turno: se acepta, se corrige la vida, se pide otra opción o se descarta. */
function PlayedByApp({
  fight,
  commit,
  onPass,
  c,
  played,
  onAgain,
  onClose,
}: Props & { c: Fighter; played: PlayedTurn; onAgain: () => void; onClose: () => void }) {
  const [hp, setHp] = useState<Record<string, number>>({});
  const { sim } = esLiveCombat;
  const outcome = withHp(played.outcome, hp);
  const label = did.played(nameOf(fight, c));
  return (
    <section
      aria-label={sim.played}
      className="bg-wiki-control flex flex-col gap-2.5 rounded-xl border border-(--wiki-focus) p-3"
    >
      <SectionTitle>{sim.played}</SectionTitle>
      <TurnLog lines={played.lines} />
      <OutcomeRows
        fight={fight}
        rows={outcome.rows}
        onlyChanged
        onHp={(id, value) => setHp((current) => ({ ...current, [id]: value }))}
      />
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => onPass(label, (f) => applyOutcome(f, outcome))}
          className="btn btn-primary col-span-2 font-bold"
        >
          <CheckIcon size={18} />
          {sim.accept}
        </button>
        <button
          type="button"
          onClick={() => {
            commit(label, (f) => applyOutcome(f, outcome));
            onClose();
          }}
          className="btn"
        >
          {sim.acceptOnly}
        </button>
        <button type="button" onClick={onAgain} className="btn">
          {sim.reroll}
        </button>
        <button type="button" onClick={onClose} className="btn btn-quiet col-span-2">
          {sim.drop}
        </button>
      </div>
    </section>
  );
}

function TurnOf(props: Props & { c: Fighter }) {
  const { fight, commit, c } = props;
  // Lo que propuso la app. El número distingue una opción de la otra
  const [auto, setAuto] = useState<{ n: number; played: PlayedTurn | string } | null>(null);
  const play = () =>
    setAuto((last) => ({ n: (last?.n ?? 0) + 1, played: playTurn(fight, newSeed()) }));
  const next = nextTurn(fight, fight.turn, [...fight.acted, c.id]);
  const follows = get(fight, next.id);
  const attacks = attacksOf(c);
  return (
    <>
      <div>
        <div className="flex items-center gap-3">
          <Avatar of={c} size="lg" />
          <div className="min-w-0 flex-1">
            <small className="text-wiki-muted block text-xs">{t.turnOf}</small>
            <h2 className="text-xl leading-tight font-bold wrap-anywhere">{nameOf(fight, c)}</h2>
          </div>
          {c.hidden && (
            <span className="border-wiki-gm-line bg-wiki-gm-tint text-wiki-gm inline-flex h-6 items-center gap-1 rounded-full border border-dashed px-2 text-xs font-bold">
              <EyeSlashIcon size={14} />
              {t.hiddenChip}
            </span>
          )}
        </div>
        {c.hidden && <p className="text-wiki-muted mt-1.5 text-[13px]">{t.hiddenTurn}</p>}
        <p className="text-wiki-soft mt-1.5 text-sm">
          {esLiveCombat.hp} <b>{c.hp}</b> / {c.hpMax}
          {c.manaMax > 0 && (
            <>
              {" · "}
              {esLiveCombat.mana} <b>{c.mana}</b> / {c.manaMax}
            </>
          )}
          {" · "}
          {esLiveCombat.reaction} <b>{reactionOf(c)}</b>
        </p>
      </div>
      {auto && typeof auto.played !== "string" ? (
        <PlayedByApp
          {...props}
          key={auto.n}
          played={auto.played}
          onAgain={play}
          onClose={() => setAuto(null)}
        />
      ) : (
        <div>
          <button
            type="button"
            disabled={!isUp(c)}
            title={esLiveCombat.sim.playHint}
            onClick={play}
            className="btn h-12 w-full"
          >
            <DiceFiveIcon size={20} />
            {esLiveCombat.sim.play}
          </button>
          {auto && (
            <p role="alert" className="text-wiki-muted mt-1 text-[13px]">
              {auto.played as string}
            </p>
          )}
        </div>
      )}
      {attacks.length === 0 && <p className="text-wiki-muted text-[13px]">{t.noAttacks}</p>}
      {attacks.length > 0 && (
        <section>
          <SectionTitle className="mb-1.5">{t.attack}</SectionTitle>
          <div className="grid gap-1.5">
            {attacks.map((kind) => {
              const Icon = ATTACK_ICONS[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  disabled={!isUp(c)}
                  onClick={() => commit(null, (f) => void newAttack(f, c.id, kind))}
                  className={bigButton}
                >
                  <Icon size={22} className="text-wiki-muted shrink-0" />
                  <span>
                    <b className="block text-[15px]">{esLiveCombat.kinds[kind]}</b>
                    <small className="text-wiki-muted font-normal">
                      {speedLabel(kind)} {c.stats[ATTACK_STATS[kind].speed] || esLiveCombat.noDice}
                      {" · "}
                      {esLiveCombat.damage} {c.stats[ATTACK_STATS[kind].damage]}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      {c.abilities.length > 0 && (
        <section>
          <SectionTitle>{t.abilities}</SectionTitle>
          <ul className="divide-wiki-line divide-y">
            {c.abilities.map((one) => {
              const paid = one.cost > 0 && alreadyPaid(fight, c, one.id);
              const short = !paid && one.cost > c.mana;
              return (
                <li key={one.id} className="flex items-center gap-2.5 py-2">
                  <div className="min-w-0 flex-1">
                    <b className="mr-2 text-sm">{one.name}</b>
                    {one.cost > 0 && (
                      <span className="text-wiki-mp text-xs font-bold whitespace-nowrap">
                        {paid ? t.paid : t.cost(one.cost)}
                      </span>
                    )}
                    {one.text && <p className="text-wiki-muted text-[13px]">{one.text}</p>}
                    {one.onHit && (
                      <p className="text-wiki-muted text-[13px]">{t.ifHits(one.onHit)}</p>
                    )}
                  </div>
                  {(one.attack || (one.cost > 0 && !paid)) && (
                    <button
                      type="button"
                      disabled={short || !isUp(c)}
                      title={short ? t.noMana : undefined}
                      onClick={() =>
                        one.attack
                          ? commit(null, (f) => {
                              const own = get(f, c.id);
                              if (own) abilityAttack(f, own, one.id);
                            })
                          : commit(did.used(one.name), (f) => {
                              const own = get(f, c.id);
                              if (own) spend(f, own, one.id, one.cost);
                            })
                      }
                      className="btn btn-sm"
                    >
                      {one.attack ? t.attack : t.use}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {follows && (
        <p className="text-wiki-muted text-sm">
          {next.newRound
            ? t.followsRound(nameOf(fight, follows), fight.round + 1)
            : t.follows(nameOf(fight, follows))}
        </p>
      )}
    </>
  );
}

function AttackSteps({ fight, commit, onMenu, a }: Props & { a: Attack }) {
  const from = get(fight, a.from);
  const target = get(fight, a.target);
  if (!from) return null;
  const name = (c: Fighter) => nameOf(fight, c);
  const ability = from.abilities.find((one) => one.id === a.abilityId);
  const stats = ATTACK_STATS[a.kind];
  /** Cambia algo del ataque y vuelve a hacer la cuenta. */
  const change = (edit: (attack: Attack) => void) =>
    commit(null, (f) => {
      if (!f.attack) return;
      edit(f.attack);
      evaluate(f);
    });

  const head = (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <small className="text-wiki-muted block text-xs">
          {ability?.name ?? esLiveCombat.kinds[a.kind]}
        </small>
        <h2 className="text-lg leading-tight font-bold wrap-anywhere">
          {t.attackTitle(name(from), t.origins[a.origin], target ? name(target) : "")}
        </h2>
      </div>
      <IconButton icon={XIcon} label={t.dropAttack} onClick={() => dropAttack(fight, commit)} />
    </div>
  );

  if (!target) {
    const others = fight.people.filter((c) => c.id !== from.id && isUp(c));
    const choices = (some: Fighter[]) => (
      <div className="grid grid-cols-2 gap-1.5">
        {some.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => commit(null, (f) => aimAt(f, c.id))}
            className={`${bigButton} gap-2 px-2 leading-tight`}
          >
            <Avatar of={c} size="sm" />
            <span className="min-w-0 flex-1 wrap-anywhere">{name(c)}</span>
            {c.hidden && <EyeSlashIcon size={16} className="text-wiki-gm shrink-0" />}
          </button>
        ))}
      </div>
    );
    const allies = others.filter((c) => c.side === from.side);
    return (
      <>
        {head}
        <SectionTitle>{t.whom}</SectionTitle>
        {choices(others.filter((c) => c.side !== from.side))}
        {allies.length > 0 && (
          <details>
            <summary className="text-wiki-link flex min-h-11 cursor-pointer items-center text-sm md:min-h-8">
              {t.ownSide}
            </summary>
            {choices(allies)}
          </details>
        )}
      </>
    );
  }

  const options = defenseOptions(fight);
  const coverer = get(fight, a.cover?.by);
  const counterKind = a.defense === "counter" ? bestAttack(target) : null;
  const defSpeedKind = counterKind === "ranged" ? "ranged" : "melee";
  const blows = a.result?.blows ?? [];
  const hurts = blows.some((one) => one.amount > 0);

  return (
    <>
      {head}
      {a.proposal && <p className="text-wiki-muted text-[13px]">{t.fromPhone(name(from))}</p>}
      {a.origin !== "delayed" && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end gap-2">
            <DiceBox
              label={speedLabel(a.kind)}
              notation={from.stats[stats.speed]}
              value={a.speed}
              onCommit={(value) =>
                change((one) => {
                  one.speed = value;
                  one.tie = null;
                })
              }
            />
            <DiceBox
              label={esLiveCombat.damage}
              notation={from.stats[stats.damage]}
              value={a.damage}
              onCommit={(value) =>
                change((one) => {
                  one.damage = value;
                })
              }
            />
            <IconButton
              icon={DiceFiveIcon}
              label={t.rollAgain}
              iconSize={22}
              onClick={() => commit(null, rollAttack)}
              className="size-11!"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-3">
            <label className="flex min-h-11 items-center gap-2 text-sm md:min-h-8">
              <input
                type="checkbox"
                checked={a.crit}
                onChange={(event) => {
                  const { checked } = event.target;
                  change((one) => {
                    one.crit = checked;
                  });
                }}
                className="accent-wiki-accent size-4.5"
              />
              {t.crit}
            </label>
            {(a.mult !== 1 || a.crit) && (
              <span className="text-wiki-muted text-[13px]">
                {t.ofDamage(
                  `${a.damage}${a.mult !== 1 ? ` × ${decimal(a.mult)}` : ""}${a.crit ? " × 2" : ""} = ${decimal(powerOf(a))}`,
                )}
              </span>
            )}
          </div>
        </div>
      )}
      {a.origin === "turn" && !a.cover && !a.result && coverers(fight).length > 0 && (
        <button
          type="button"
          onClick={(event) => onMenu({ kind: "cover", anchor: event.currentTarget })}
          className="btn btn-sm btn-quiet self-start"
        >
          <PersonArmsSpreadIcon size={18} />
          {t.cover}
        </button>
      )}
      {a.cover && coverer && (
        <p className="text-wiki-muted text-[13px]">
          {t.covered(name(coverer), a.cover.arrives, a.cover.speed, a.speed)}
        </p>
      )}
      {options.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <SectionTitle>{t.howDefends(name(target))}</SectionTitle>
          {target.pj &&
            !a.defense &&
            (from.hidden ? (
              <Note icon={EyeSlashIcon} tone="gm">
                <span className="min-w-0 flex-1">{t.hiddenAttacker(name(from), name(target))}</span>
              </Note>
            ) : (
              <p className="text-wiki-muted text-[13px]">{t.asked(name(target))}</p>
            ))}
          <Choices>
            {DEFENSES.filter((one) => a.allowed.includes(one)).map((one) => {
              const Icon = DEFENSE_ICONS[one];
              return (
                <button
                  key={one}
                  type="button"
                  aria-pressed={a.defense === one}
                  disabled={!options.includes(one)}
                  title={esLiveCombat.defenses[one].help}
                  onClick={() => a.defense !== one && commit(null, (f) => defend(f, one))}
                  className={choiceClass}
                >
                  <Icon size={18} />
                  {esLiveCombat.defenses[one].name}
                </button>
              );
            })}
          </Choices>
        </section>
      )}
      {a.defense && a.defense !== "none" && (a.defSpeed !== null || a.defDamage !== null) && (
        <div className="flex items-end gap-2">
          {a.defSpeed !== null && (
            <DiceBox
              label={speedLabel(defSpeedKind)}
              notation={target.stats[ATTACK_STATS[defSpeedKind].speed]}
              value={a.defSpeed}
              onCommit={(value) =>
                change((one) => {
                  one.defSpeed = value;
                  one.tie = null;
                })
              }
            />
          )}
          {a.defDamage !== null && (
            <DiceBox
              label={esLiveCombat.damage}
              notation={target.stats[defenseStat(target)]}
              value={a.defDamage}
              onCommit={(value) =>
                change((one) => {
                  one.defDamage = value;
                })
              }
            />
          )}
          <IconButton
            icon={DiceFiveIcon}
            label={t.rollDefenseAgain}
            iconSize={22}
            onClick={() => {
              const { defense } = a;
              if (defense && defense !== "none") commit(null, (f) => defend(f, defense));
            }}
            className="size-11!"
          />
        </div>
      )}
      {isTied(a) && (
        <section className="flex flex-col gap-1.5">
          <p className="font-bold">{t.tied(name(target))}</p>
          <Choices>
            {(["quick", "weak"] as const).map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={a.tie === one}
                title={esLiveCombat.ties[one].help}
                onClick={() => commit(null, (f) => breakTie(f, one))}
                className={choiceClass}
              >
                {esLiveCombat.ties[one].name}
              </button>
            ))}
          </Choices>
        </section>
      )}
      {a.result && (
        <section
          aria-live="polite"
          className="border-wiki-glass-line flex flex-col gap-2.5 rounded-xl border bg-[color-mix(in_srgb,var(--wiki-bg)_45%,transparent)] p-3"
        >
          <p>{a.result.reason}</p>
          {blows.map((blow, index) => {
            const hit = get(fight, blow.target);
            const label = t.loses(hit ? name(hit) : "");
            return (
              <div key={index} className="flex items-center gap-2.5 font-bold">
                <span className="min-w-0 flex-1">{label}</span>
                <NumberBox
                  value={blow.amount}
                  label={label}
                  onCommit={(value) =>
                    commit(null, (f) => {
                      const one = f.attack?.result?.blows[index];
                      if (one) one.amount = value;
                    })
                  }
                  className="border-wiki-glass-line-strong rounded-wiki h-11 w-20 border bg-transparent text-center text-xl font-bold tabular-nums"
                />
              </div>
            );
          })}
          {blows.length === 0 && !a.result.next && <p className="font-bold">{t.losesNothing}</p>}
          <button
            type="button"
            onClick={() => apply(fight, commit, true)}
            className="btn btn-primary btn-lg w-full text-base font-bold"
          >
            {hurts ? (a.result.next ? t.applyNext : t.apply) : a.result.next ? t.doneNext : t.done}
          </button>
          {a.result.next && (
            <>
              <p className="text-wiki-muted text-[13px]">{t.after(a.result.nextText)}</p>
              <button
                type="button"
                onClick={() => apply(fight, commit, false)}
                className="btn btn-sm btn-quiet self-center"
              >
                {hurts ? t.applyStop : t.stop}
              </button>
            </>
          )}
        </section>
      )}
    </>
  );
}

const Choices = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-2 gap-1.5">{children}</div>
);
const choiceClass =
  "btn h-11 min-w-0 px-2 aria-pressed:border-wiki-accent aria-pressed:bg-wiki-accent-tint aria-pressed:text-wiki-accent";

export function dropAttack(fight: Fight, commit: Commit) {
  const own = fight.attack?.proposal;
  commit(null, (f) => {
    // Una propuesta en espera es otra cosa: acá se deja el ataque abierto
    const waiting = f.proposal;
    f.proposal = null;
    if (own) dropProposal(f);
    else f.attack = null;
    f.proposal = waiting;
  });
}

function apply(fight: Fight, commit: Commit, follow: boolean) {
  const a = fight.attack;
  if (!a?.result) return;
  const name = (id: string) => {
    const c = get(fight, id);
    return c ? nameOf(fight, c) : "";
  };
  const blows = a.result.blows.filter((one) => one.amount > 0);
  commit(
    blows.length > 0
      ? list(blows.map((one) => did.hurt(one.amount, name(one.target))))
      : did.attack(name(a.from)),
    (f) => applyAttack(f, follow),
  );
}
