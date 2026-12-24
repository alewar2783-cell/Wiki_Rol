"use client";

import { type ReactNode, useState } from "react";
import { inputClass } from "@/components/bestiary/ui";
import { ArrowLeftIcon } from "@/components/icons/arrow-left";
import { CloudSlashIcon } from "@/components/icons/cloud-slash";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { EyeIcon } from "@/components/icons/eye";
import { WarningIcon } from "@/components/icons/warning";
import { IconButton } from "@/components/shell/ui";
import { diceMax, rollStat } from "@/engines/combat/dice";
import { chance } from "@/engines/combat/rng";
import { esLiveCombat } from "@/i18n/live-combat";
import { lower } from "@/lib/live-combat/fight";
import type { PlayerInput } from "@/lib/live-combat/inputs";
import type { PlayerView, ViewAttack, ViewMe, ViewRow } from "@/lib/live-combat/player-view";
import type { PlayerCombat } from "@/server/queries/live-combat";
import { ATTACK_ICONS, DEFENSE_ICONS, speedLabel } from "./kinds";
import { PublicNotes } from "./notes";
import { Avatar, Bar, DiceBox, diceInput, digits, Note, SectionTitle, whole } from "./parts";
import { usePlayerCombat } from "./use-player-combat";

const { player: t, words } = esLiveCombat;
const decimal = (value: number) => String(value).replace(".", ",");
type FightView = Extract<PlayerView, { state: "fight" }>;
type Send = (input: PlayerInput) => Promise<boolean>;

/**
 * Combate en vivo, el celular del jugador. Dibuja SOLO lo que trae su vista, que ya viene recortada de la base: si algo
 * no está ahí, no se puede ver.
 */
export function PlayerCombatScreen({
  worldSlug,
  participationId,
  initial,
  readOnly,
}: {
  worldSlug: string;
  participationId: string;
  initial: PlayerCombat;
  /** El GM mirando con «Ver como…». */
  readOnly: boolean;
}) {
  const { data, stale, error, sending, send } = usePlayerCombat({
    worldSlug,
    participationId,
    initial,
  });
  const { view } = data;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-2.5">
      <h1 className="sr-only">{t.title}</h1>
      {readOnly && (
        <Note icon={EyeIcon} tone="gm">
          <span className="min-w-0 flex-1">{t.viewAs}</span>
        </Note>
      )}
      {stale && (
        <Note icon={CloudSlashIcon} live>
          <span className="min-w-0 flex-1">{esLiveCombat.sync.stale}</span>
        </Note>
      )}
      {error && (
        <Note icon={WarningIcon} live>
          <span className="min-w-0 flex-1">{error}</span>
        </Note>
      )}
      {view.state === "none" && <Banner title={t.none} note={t.noneHint} label={t.title} />}
      {view.state === "end" && (
        <>
          <Banner
            title={t.ended}
            note={`${esLiveCombat.count.rounds(view.rounds)}.`}
            label={t.title}
          />
          {view.enemies.length > 0 && (
            <ul className="wiki-glass px-4 py-3">
              {view.enemies.map((one, index) => (
                <li key={index} className="flex min-h-10 items-center justify-between gap-3">
                  <b>{one.name}</b>
                  {one.word && <Word word={one.word} />}
                </li>
              ))}
            </ul>
          )}
          <PublicNotes notes={view.notes} />
        </>
      )}
      {view.state === "fight" && (
        <InFight
          view={view}
          waiting={data.waiting}
          send={send}
          off={readOnly || sending}
          readOnly={readOnly}
        />
      )}
    </div>
  );
}

function Banner({
  label,
  title,
  note,
  mine = false,
}: {
  label: string;
  title: string;
  note?: string | undefined;
  mine?: boolean;
}) {
  return (
    <div
      role="status"
      className={`rounded-wiki-panel border px-4 py-3.5 ${mine ? "bg-wiki-accent text-wiki-bg border-transparent" : "border-wiki-glass-line bg-wiki-glass"}`}
    >
      <small className={`text-xs font-bold ${mine ? "" : "text-wiki-muted"}`}>{label}</small>
      <p className={`leading-tight font-bold wrap-anywhere ${mine ? "text-4xl" : "text-[1.7rem]"}`}>
        {title}
      </p>
      {note && <p className={`mt-1 ${mine ? "" : "text-wiki-soft"}`}>{note}</p>}
    </div>
  );
}

function InFight({
  view,
  waiting,
  send,
  off,
  readOnly,
}: {
  view: FightView;
  waiting: string[];
  send: Send;
  off: boolean;
  readOnly: boolean;
}) {
  const { turn, next } = view;
  return (
    <>
      <Banner
        mine={turn.me}
        label={t.round(view.round)}
        title={turn.me ? t.yourTurn : t.turnOf(turn.name)}
        note={next ? (next.me ? t.thenYou : t.then(next.name)) : undefined}
      />
      {view.request && (
        <Request
          request={view.request}
          waiting={waiting.includes("defend") || waiting.includes("tie")}
          send={send}
          off={off}
        />
      )}
      {view.attack && (
        <MyAttack
          // Un turno nuevo empieza de cero
          key={view.round}
          attack={view.attack}
          options={view.attacks}
          waiting={waiting.includes("attack") || waiting.includes("again")}
          send={send}
          off={off}
        />
      )}
      {view.notices.length > 0 && (
        <ul aria-label={t.latest} className="text-wiki-muted px-1.5 text-sm">
          {view.notices.map((notice, index) => (
            <li key={index} className={index === 0 ? "text-wiki-text" : ""}>
              {notice}
            </li>
          ))}
        </ul>
      )}
      <PublicNotes notes={view.notes} />
      <Me
        me={view.me}
        send={send}
        off={off}
        waiting={waiting.includes("hp") || waiting.includes("mana")}
        readOnly={readOnly}
      />
      <section className="wiki-glass px-4 py-3">
        <SectionTitle className="mb-1">{t.inFight}</SectionTitle>
        <ul aria-label={t.inFight}>
          {view.list.map((row) => (
            <ListRow key={row.key} row={row} />
          ))}
        </ul>
      </section>
      <Skills view={view} send={send} off={off} waiting={waiting.includes("mana")} />
    </>
  );
}

const urgent = "bg-wiki-canvas rounded-wiki-panel p-3.5";

function Request({
  request,
  waiting,
  send,
  off,
}: {
  request: NonNullable<FightView["request"]>;
  waiting: boolean;
  send: Send;
  off: boolean;
}) {
  if (waiting || (request.chosen && !request.tied))
    return (
      <section role="status" className={`${urgent} border-wiki-glass-line-strong border`}>
        {request.chosen && !waiting
          ? t.chose(lower(esLiveCombat.defenses[request.chosen].name))
          : t.delivering}
      </section>
    );
  const options: {
    key: string;
    name: string;
    help: string;
    input: PlayerInput;
    icon?: ReactNode;
  }[] = request.tied
    ? (["quick", "weak"] as const).map((choice) => ({
        key: choice,
        ...esLiveCombat.ties[choice],
        input: { kind: "tie", choice },
      }))
    : request.options.map((defense) => {
        const Icon = DEFENSE_ICONS[defense];
        return {
          key: defense,
          ...esLiveCombat.defenses[defense],
          input: { kind: "defend", defense },
          icon: <Icon size={22} className="text-wiki-muted" />,
        };
      });
  return (
    <section role="alert" className={`${urgent} border-wiki-danger border-2`}>
      <h2 className="text-xl leading-tight font-bold wrap-anywhere">
        {request.tied ? t.tied : t.attacks(request.from)}
      </h2>
      {!request.tied && <p>{t.howDefend}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {options.map(({ key, name, help, input, icon }) => (
          <button
            key={key}
            type="button"
            disabled={off}
            onClick={() => void send(input)}
            className="border-wiki-glass-line-strong bg-wiki-control flex min-h-23 flex-col items-start rounded-xl border px-3 py-2.5 text-left hover:border-(--wiki-focus)"
          >
            {icon}
            <b>{name}</b>
            <small className="text-wiki-muted text-xs leading-snug">{help}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

const rollOnce = (notation: string) =>
  String(Math.max(0, rollStat(notation, {}, Math.random).total));

const card =
  "border-wiki-glass-line-strong bg-wiki-glass rounded-wiki-panel grid gap-2 border p-3.5";
const choice =
  "btn h-auto min-h-12.5 min-w-0 justify-start gap-3 px-3 py-1.5 text-left text-[15px] whitespace-normal";

/** En su turno: con qué, a quién, los dados y mandar. Nada de esto cambia la pelea hasta que el GM lo acepta. */
function MyAttack({
  attack,
  options,
  waiting,
  send,
  off,
}: {
  attack: NonNullable<FightView["attack"]>;
  options: ViewAttack[];
  waiting: boolean;
  send: Send;
  off: boolean;
}) {
  const [withKey, setWithKey] = useState<string | null>(null);
  const [toKey, setToKey] = useState<string | null>(null);
  const [speed, setSpeed] = useState("");
  const [damage, setDamage] = useState("");
  const [crit, setCrit] = useState(false);
  const clear = () => {
    setSpeed("");
    setDamage("");
    setCrit(false);
  };

  if (attack.sent)
    return (
      <section role="status" className={card}>
        <h2 className="text-lg font-bold">{t.sent}</h2>
        <p>
          {t.sentText(
            attack.label,
            attack.target ?? "",
            attack.speed,
            `${attack.damage}${attack.mult !== 1 ? ` × ${decimal(attack.mult)}` : ""}`,
          )}
          {attack.crit && ` ${t.critNote}`}
        </p>
        <p className="text-wiki-muted">{t.solving}</p>
      </section>
    );
  if (waiting)
    return (
      <section role="status" className={card}>
        <p>{t.delivering}</p>
      </section>
    );

  const keyOf = (one: ViewAttack) => `${one.kind}:${one.abilityId ?? ""}`;
  const weapon = options.find((one) => keyOf(one) === withKey && one.affordable);
  // Si el elegido dejó de estar a la vista, se vuelve a elegir
  const target = attack.targets.find((one) => one.key === toKey);

  if (attack.again && !weapon)
    return (
      <section className={card}>
        <p>{t.already}</p>
        <button
          type="button"
          disabled={off}
          onClick={() => void send({ kind: "again" })}
          className="btn btn-quiet min-h-11 justify-self-center"
        >
          {t.again}
        </button>
      </section>
    );
  if (attack.targets.length === 0 || options.length === 0) return null;

  if (!weapon)
    return (
      <section className={card}>
        <h2 className="text-lg font-bold">{t.withWhat}</h2>
        {options.map((one) => {
          const Icon = ATTACK_ICONS[one.kind];
          return (
            <button
              key={keyOf(one)}
              type="button"
              disabled={off || !one.affordable}
              title={one.affordable ? undefined : esLiveCombat.desk.noMana}
              onClick={() => {
                setWithKey(keyOf(one));
                clear();
              }}
              className={choice}
            >
              <Icon size={22} className="text-wiki-muted shrink-0" />
              <span>
                <b className="block">{one.label}</b>
                <small className="text-wiki-muted font-normal">
                  {speedLabel(one.kind)} {one.speed || esLiveCombat.noDice} · {esLiveCombat.damage}{" "}
                  {one.damage}
                  {one.mult !== 1 && ` × ${decimal(one.mult)}`}
                  {one.cost > 0 && ` · ${esLiveCombat.desk.cost(one.cost)}`}
                </small>
              </span>
            </button>
          );
        })}
      </section>
    );

  const back = (onClick: () => void, title: string) => (
    <div className="flex items-center gap-2">
      <h2 className="min-w-0 flex-1 text-lg leading-tight font-bold wrap-anywhere">{title}</h2>
      <IconButton icon={ArrowLeftIcon} label={t.goBack} onClick={onClick} />
    </div>
  );

  if (!target)
    return (
      <section className={card}>
        {back(() => setWithKey(null), t.whom)}
        {attack.targets.map((one) => (
          <button
            key={one.key}
            type="button"
            disabled={off}
            onClick={() => {
              setToKey(one.key);
              clear();
            }}
            className={choice}
          >
            <Avatar of={one} />
            <span className="wrap-anywhere">{one.name}</span>
          </button>
        ))}
      </section>
    );

  const roll = () => {
    setSpeed(rollOnce(weapon.speed));
    setDamage(rollOnce(weapon.damage));
    setCrit(chance(weapon.crit / 100, Math.random));
  };
  // Lo escrito a mano no pasa de lo que da el dado
  const upTo = (text: string, notation: string) => {
    const value = whole(text);
    return value === null ? "" : String(Math.min(value, diceMax(notation, {})));
  };
  const ready = speed !== "" && damage !== "";
  const box = (value: string, notation: string, label: string, set: (text: string) => void) => (
    <DiceBox label={label} notation={notation}>
      <input
        value={value}
        inputMode="numeric"
        autoComplete="off"
        placeholder="–"
        aria-label={label}
        onChange={(event) => {
          set(upTo(event.target.value, notation));
          setCrit(false);
        }}
        className={`${diceInput} h-13! text-2xl!`}
      />
    </DiceBox>
  );
  return (
    <section className={card}>
      {back(() => setToKey(null), t.whatTo(weapon.label, target.name))}
      <div className="flex gap-2">
        {box(speed, weapon.speed, speedLabel(weapon.kind), setSpeed)}
        {box(damage, weapon.damage, esLiveCombat.damage, setDamage)}
      </div>
      {crit && (
        <p className="font-bold" role="status">
          {t.critNote}
        </p>
      )}
      <button
        type="button"
        disabled={off}
        onClick={roll}
        className={`btn h-12.5 text-base font-bold ${ready ? "btn-quiet" : "btn-primary"}`}
      >
        <DiceFiveIcon size={20} />
        {ready ? t.rollAgain : t.roll}
      </button>
      {ready ? (
        <button
          type="button"
          disabled={off}
          onClick={async () => {
            const sent = await send({
              kind: "attack",
              attack: weapon.kind,
              abilityId: weapon.abilityId,
              target: target.key,
              speed: Number(speed),
              damage: Number(damage),
              crit,
            });
            if (!sent) return;
            setWithKey(null);
            setToKey(null);
            clear();
          }}
          className="btn btn-primary h-12.5 text-base font-bold"
        >
          {t.send}
        </button>
      ) : (
        <p className="text-wiki-muted text-[13px]">{t.orWrite}</p>
      )}
    </section>
  );
}

function Me({
  me,
  send,
  off,
  waiting,
  readOnly,
}: {
  me: ViewMe;
  send: Send;
  off: boolean;
  waiting: boolean;
  readOnly: boolean;
}) {
  const [amount, setAmount] = useState("");
  const change = async (sign: 1 | -1) => {
    const value = whole(amount);
    if (value && (await send({ kind: "hp", delta: sign * value }))) setAmount("");
  };
  const gauge = (label: string, { now, max }: { now: number; max: number }, mana: boolean) => (
    <div>
      <p className="text-wiki-soft mb-1 flex items-baseline justify-between font-semibold">
        {label}
        <b className={`text-wiki-text leading-tight tabular-nums ${mana ? "text-xl" : "text-3xl"}`}>
          {now}
          <small className="text-wiki-muted text-[15px]"> / {max}</small>
        </b>
      </p>
      <span className="flex">
        <Bar now={now} max={max} mana={mana} />
      </span>
    </div>
  );
  return (
    <section className="wiki-glass flex flex-col gap-3 px-4 py-3.5">
      {me.hp && gauge(t.yourHp, me.hp, false)}
      {me.mana && gauge(t.yourMana, me.mana, true)}
      {me.effects.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {me.effects.map((effect) => (
            <li
              key={effect.name}
              title={effect.left === null ? undefined : t.roundsLeft}
              className="text-wiki-danger flex min-h-7 items-center rounded-full bg-[color-mix(in_srgb,var(--wiki-danger)_14%,transparent)] px-2.5 text-sm font-bold"
            >
              {effect.name}
              {effect.left !== null && ` ${effect.left}`}
            </li>
          ))}
        </ul>
      )}
      {me.hp && !readOnly && (
        <div className="grid grid-cols-[4.75rem_1fr_1fr] gap-1.5">
          <input
            value={amount}
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            aria-label={t.howMuch}
            onChange={(event) => setAmount(digits(event.target.value))}
            className={`${inputClass} text-center font-bold md:h-11`}
          />
          <button
            type="button"
            disabled={off || !whole(amount)}
            onClick={() => void change(-1)}
            className="btn h-11"
          >
            {t.lost}
          </button>
          <button
            type="button"
            disabled={off || !whole(amount)}
            onClick={() => void change(1)}
            className="btn h-11"
          >
            {t.gained}
          </button>
        </div>
      )}
      {waiting && (
        <p role="status" className="text-wiki-muted text-[13px]">
          {t.delivering}
        </p>
      )}
    </section>
  );
}

const TONE: Record<string, string> = {
  [words.fine]: "text-wiki-success",
  [words.hurt]: "text-wiki-warning",
  [words.bad]: "text-wiki-danger",
  [words.edge]: "text-wiki-danger",
};
const Word = ({ word }: { word: string }) => (
  <span className={`shrink-0 text-sm font-bold ${TONE[word] ?? "text-wiki-muted"}`}>{word}</span>
);

function ListRow({ row }: { row: ViewRow }) {
  return (
    <li
      aria-current={row.turn || undefined}
      className={`-mx-2 flex min-h-11 items-center gap-2.5 rounded-[10px] px-2 py-1 ${row.turn ? "bg-wiki-accent-tint" : ""} ${row.out ? "opacity-55" : ""}`}
    >
      <Avatar of={row} />
      <span className="min-w-0 flex-1 leading-tight">
        <b className="wrap-anywhere">{row.name}</b>
        {row.me && <span className="text-wiki-muted text-xs"> {t.you}</span>}
        {row.effects.length > 0 && (
          <small className="text-wiki-danger block text-xs">{row.effects.join(", ")}</small>
        )}
      </span>
      {row.hp ? (
        <span className="shrink-0 text-sm font-bold tabular-nums">
          {row.hp.now} / {row.hp.max}
        </span>
      ) : (
        row.word && <Word word={row.word} />
      )}
    </li>
  );
}

function Skills({
  view,
  send,
  off,
  waiting,
}: {
  view: FightView;
  send: Send;
  off: boolean;
  waiting: boolean;
}) {
  const plainAttacks = view.attacks.filter((one) => one.abilityId === null);
  const { abilities, mana, up } = view.me;
  if (plainAttacks.length + abilities.length === 0) return null;
  return (
    <section className="wiki-glass flex flex-col gap-3 px-4 py-3">
      {plainAttacks.length > 0 && (
        <div>
          <SectionTitle>{t.yourAttacks}</SectionTitle>
          <ul className="divide-wiki-line divide-y">
            {plainAttacks.map((one) => {
              const Icon = ATTACK_ICONS[one.kind];
              return (
                <li key={one.kind} className="flex items-center gap-2.5 py-2">
                  <div className="min-w-0 flex-1">
                    <b className="text-sm">{one.label}</b>
                    <p className="text-wiki-muted text-[13px]">
                      {speedLabel(one.kind)} {one.speed || esLiveCombat.noDice} ·{" "}
                      {esLiveCombat.damage} {one.damage}
                    </p>
                  </div>
                  <Icon size={18} className="text-wiki-muted" />
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {abilities.length > 0 && (
        <div>
          <SectionTitle>{t.yourAbilities}</SectionTitle>
          <ul className="divide-wiki-line divide-y">
            {abilities.map((one) => (
              <li key={one.id} className="flex items-center gap-2.5 py-2">
                <div className="min-w-0 flex-1">
                  <b className="mr-2 text-sm">{one.name}</b>
                  {one.cost > 0 && (
                    <span className="text-wiki-mp text-xs font-bold whitespace-nowrap">
                      {esLiveCombat.desk.cost(one.cost)}
                    </span>
                  )}
                  {one.text && <p className="text-wiki-muted text-[13px]">{one.text}</p>}
                </div>
                {one.cost > 0 && !one.isAttack && up && (
                  <button
                    type="button"
                    disabled={off || waiting || one.used || (mana !== null && one.cost > mana.now)}
                    onClick={() => void send({ kind: "mana", abilityId: one.id })}
                    className="btn btn-sm"
                  >
                    {one.used ? t.used : t.use}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
