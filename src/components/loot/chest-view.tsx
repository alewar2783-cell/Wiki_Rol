import { CoinsIcon } from "@/components/icons/coins";
import { CopyIcon } from "@/components/icons/copy";
import { DiamondIcon } from "@/components/icons/diamond";
import type { IconComponent } from "@/components/icons/icon";
import { PackageIcon } from "@/components/icons/package";
import { ShieldChevronIcon } from "@/components/icons/shield-chevron";
import { SwordIcon } from "@/components/icons/sword";
import {
  type Chest,
  type Coin,
  COINS,
  type Gear,
  type Kind,
  kindRoll,
  KINDS,
  type RollId,
  type Rolls,
  ROLLS,
  type Section,
  type Step,
} from "@/engines/loot/chest";
import { esLoot as t } from "@/i18n/loot";
import { sectionText } from "@/lib/loot/summary";
import type { ChestMember } from "@/server/queries/loot";
import { LuckBox } from "./luck-box";
import { RollField } from "./roll-field";

export type ChestSettings = {
  /** Vacío: sin personaje. */
  member: string;
  luck: number;
  relicUnlocked: boolean;
  rollForPlayer: boolean;
};

const KIND_ICONS: Record<Kind, IconComponent> = {
  gold: CoinsIcon,
  object: PackageIcon,
  weapon: SwordIcon,
  armor: ShieldChevronIcon,
  relic: DiamondIcon,
};
const card = "wiki-glass flex min-w-0 flex-col gap-3 p-3 md:p-4";
const field =
  "border-wiki-border bg-wiki-bg rounded-wiki min-h-11 min-w-0 border px-2 text-base md:min-h-9 md:text-sm";

type Dice = {
  onRoll: (id: RollId, roll: number | null) => void;
  onReroll: (id: RollId) => void;
};

/** Lo que se ve del cofre, sin estado (se prueba con renderToStaticMarkup). */
export function ChestView({
  party,
  settings,
  rolls,
  chest,
  pickedKinds,
  copy,
  onSettings,
  onOpen,
  onKinds,
  onPick,
  onCoin,
  onPoli,
  cost,
  onCost,
  onCopy,
  ...dice
}: Dice & {
  party: ChestMember[];
  settings: ChestSettings;
  rolls: Rolls;
  chest: Chest;
  pickedKinds: boolean;
  copy: "idle" | "copied" | "failed";
  onSettings: (patch: Partial<ChestSettings>) => void;
  onOpen: () => void;
  /** `null`: volver a lo que dicen los dados. */
  onKinds: (kinds: Kind[] | null) => void;
  onPick: (id: RollId, option: string) => void;
  onCoin: (coin: Coin) => void;
  onPoli: (kind: Gear, poli: boolean) => void;
  /** La suerte a restar puesta a mano; nulo: la calculada. */
  cost: number | null;
  onCost: (cost: number | null) => void;
  onCopy: () => void;
}) {
  const kinds = chest.sections.map((one) => one.kind);
  const opened = rolls.value !== undefined;
  return (
    <div className="flex flex-col gap-3 pb-20 md:pb-0">
      <h1 className="text-2xl font-bold">{t.title}</h1>

      <section aria-label={t.title} className={card}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm">
            <span className="text-wiki-muted">{t.character}</span>
            <select
              value={settings.member}
              onChange={(event) => onSettings({ member: event.target.value })}
              className={field}
            >
              <option value="">{t.noCharacter}</option>
              {party.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-wiki-muted">{t.luck}</span>
            <LuckBox
              value={settings.luck}
              onChange={(luck) => onSettings({ luck })}
              className={`${field} w-28 tabular-nums`}
            />
          </label>
          <button type="button" className="btn btn-primary min-h-11 md:min-h-9" onClick={onOpen}>
            {t.open}
          </button>
        </div>
        <div className="flex flex-wrap gap-x-5">
          <Check
            label={t.rollForPlayer}
            checked={settings.rollForPlayer}
            onChange={(rollForPlayer) => onSettings({ rollForPlayer })}
          />
          <Check
            label={t.relicUnlocked}
            checked={settings.relicUnlocked}
            onChange={(relicUnlocked) => onSettings({ relicUnlocked })}
          />
        </div>
      </section>

      <section aria-label={t.contents} className={card}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {(["value", "luck"] as const).map((id) => (
            <div key={id} className="flex flex-wrap items-center gap-2 text-sm">
              <span>
                {t.steps[id]} <Who id={id} />
              </span>
              <RollField
                id={id}
                roll={rolls[id] ?? null}
                onRoll={(roll) => dice.onRoll(id, roll)}
                onReroll={() => dice.onReroll(id)}
              />
              {id === "luck" && <StepOutcome step={chest.luck} onPick={onPick} />}
            </div>
          ))}
        </div>
        <p role="status" className="font-bold">
          {chest.count !== null ? t.things(chest.count) : opened ? t.waitingLuck : t.start}
        </p>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-1.5">
          {KINDS.map((kind) => {
            const Icon = KIND_ICONS[kind];
            const on = kinds.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() => onKinds(on ? kinds.filter((one) => one !== kind) : [...kinds, kind])}
                className="border-wiki-glass-line aria-pressed:border-wiki-accent aria-pressed:bg-wiki-accent-tint text-wiki-soft aria-pressed:text-wiki-text flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold"
              >
                <Icon size={16} className="shrink-0" />
                {t.kinds[kind]}
                <span className="text-wiki-muted ml-auto font-normal tabular-nums">
                  {rolls[kindRoll(kind)]}
                </span>
              </button>
            );
          })}
        </div>
        {pickedKinds && (
          <button type="button" className="btn self-start" onClick={() => onKinds(null)}>
            {t.backToDice}
          </button>
        )}
      </section>

      {chest.sections.length > 0 && (
        <>
          <div className="pane-lg:grid-cols-2 grid grid-cols-[minmax(0,1fr)] items-start gap-3">
            {chest.sections.map((section) => (
              <SectionCard
                key={section.kind}
                section={section}
                onPick={onPick}
                onCoin={onCoin}
                onPoli={onPoli}
                {...dice}
              />
            ))}
          </div>
          <LuckCost chest={chest} luck={settings.luck} cost={cost} onCost={onCost} />
          <div className="flex items-center gap-3">
            <button type="button" className="btn" onClick={onCopy}>
              <CopyIcon size={16} />
              {t.copy}
            </button>
            <span role="status" className="text-wiki-muted text-sm">
              {copy === "copied" ? t.copied : copy === "failed" ? t.copyFailed : ""}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

function SectionCard({
  section,
  onPick,
  onCoin,
  onPoli,
  ...dice
}: Dice & {
  section: Section;
  onPick: (id: RollId, option: string) => void;
  onCoin: (coin: Coin) => void;
  onPoli: (kind: Gear, poli: boolean) => void;
}) {
  const { kind, poli } = section;
  const Icon = KIND_ICONS[section.kind];
  return (
    <section aria-label={t.kinds[section.kind]} className={card}>
      <div className="flex flex-col gap-0.5">
        <h2 className="flex items-center gap-2 font-bold">
          <Icon size={18} />
          {t.kinds[section.kind]}
        </h2>
        <p className="text-sm">{sectionText(section)}</p>
      </div>
      <ul className="flex flex-col gap-1.5">
        {section.steps.map((step) => (
          <StepRow key={step.id} step={step} onPick={onPick} {...dice} />
        ))}
        {poli && (kind === "weapon" || kind === "armor") && (
          <>
            <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="min-w-32 flex-1">{t.isPoli}</span>
              <Outcome
                label={t.outcome(t.isPoli)}
                value={poli.status === "yes" || poli.status === "no" ? poli.status : null}
                empty={poli.status === "again" ? t.again : t.pending}
                options={["yes", "no"]}
                names={t.options}
                onChange={(option) => onPoli(kind, option === "yes")}
              />
              {poli.need !== null && (
                <span className="text-wiki-muted w-full text-xs">{t.poliNeed(poli.need)}</span>
              )}
            </li>
            {poli.existed && <StepRow step={poli.existed} onPick={onPick} {...dice} />}
          </>
        )}
        {section.kind === "gold" && (
          <li className="flex items-center gap-2 text-sm">
            <span className="flex-1">{t.coin}</span>
            <Outcome
              label={t.outcome(t.coin)}
              value={section.gold?.coin ?? null}
              options={COINS}
              names={t.coins}
              onChange={(option) => {
                const coin = COINS.find((one) => one === option);
                if (coin) onCoin(coin);
              }}
            />
          </li>
        )}
      </ul>
    </section>
  );
}

function StepRow({
  step,
  onPick,
  onRoll,
  onReroll,
}: Dice & { step: Step; onPick: (id: RollId, option: string) => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="min-w-32 flex-1">
        {t.steps[step.id]} <Who id={step.id} />
      </span>
      <RollField
        id={step.id}
        roll={step.roll}
        onRoll={(roll) => onRoll(step.id, roll)}
        onReroll={() => onReroll(step.id)}
      />
      {step.options.length > 0 && <StepOutcome step={step} onPick={onPick} />}
    </li>
  );
}

function StepOutcome({
  step,
  onPick,
}: {
  step: Step;
  onPick: (id: RollId, option: string) => void;
}) {
  return (
    <Outcome
      label={t.outcome(t.steps[step.id])}
      value={step.result}
      empty={step.again ? t.again : t.pending}
      options={step.options}
      // En las tiradas de suerte, `neutral` es Neutro; en una pieza, ni maldita ni bendita
      names={
        step.options.includes("perfect") ? { ...t.options, neutral: t.neutralLuck } : t.options
      }
      onChange={(option) => onPick(step.id, option)}
    />
  );
}

/** Cuánta suerte gasta el cofre. Solo lo muestra: la ficha la cambia el GM. */
function LuckCost({
  chest,
  luck,
  cost,
  onCost,
}: {
  chest: Chest;
  luck: number;
  cost: number | null;
  onCost: (cost: number | null) => void;
}) {
  const total = cost ?? chest.luckCost;
  const spent = chest.sections.filter((one) => one.luckCost > 0);
  return (
    <section aria-label={t.luckCost} className={card}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex items-center gap-2 text-sm">
          {t.luckCost}
          <LuckBox
            value={total}
            min={0}
            onChange={onCost}
            className={`${field} w-20 text-center tabular-nums`}
          />
        </label>
        <strong className="tabular-nums">{t.luckAfter(luck, luck - total)}</strong>
        {cost !== null && cost !== chest.luckCost && (
          <button type="button" className="btn" onClick={() => onCost(null)}>
            {t.backToCost(chest.luckCost)}
          </button>
        )}
      </div>
      <p className="text-wiki-muted text-sm tabular-nums">
        {spent.length === 0
          ? t.noLuckCost
          : spent.map((one) => t.luckCostOf(t.kinds[one.kind], one.luckCost)).join(" · ")}
      </p>
    </section>
  );
}

/** Lo que salió. Se puede elegir otra cosa a mano. */
function Outcome({
  label,
  value,
  empty = t.pending,
  options,
  names,
  onChange,
}: {
  label: string;
  value: string | null;
  /** Qué dice cuando todavía no hay resultado. */
  empty?: string;
  options: readonly string[];
  names: Record<string, string>;
  onChange: (option: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      className={`${field} w-44`}
    >
      {value === null && (
        <option value="" disabled>
          {empty}
        </option>
      )}
      {options.map((option) => (
        <option key={option} value={option}>
          {names[option]}
        </option>
      ))}
    </select>
  );
}

function Who({ id }: { id: RollId }) {
  return (
    <span className="text-wiki-muted text-xs whitespace-nowrap">
      {ROLLS[id].who === "player" ? t.byPlayer : t.byGm}
    </span>
  );
}

function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm md:min-h-9">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-wiki-accent size-4.5"
      />
      {label}
    </label>
  );
}
