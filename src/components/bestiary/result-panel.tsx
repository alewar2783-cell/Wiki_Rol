"use client";

import Link from "next/link";
import { type ReactNode, useState } from "react";
import { ArrowCounterClockwiseIcon } from "@/components/icons/arrow-counter-clockwise";
import { BookmarkSimpleIcon } from "@/components/icons/bookmark-simple";
import { CaretDownIcon } from "@/components/icons/caret-down";
import { CaretUpIcon } from "@/components/icons/caret-up";
import { CopyIcon } from "@/components/icons/copy";
import { DotsThreeIcon } from "@/components/icons/dots-three";
import { EraserIcon } from "@/components/icons/eraser";
import { FlagIcon } from "@/components/icons/flag";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { PawPrintIcon } from "@/components/icons/paw-print";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { SwordIcon } from "@/components/icons/sword";
import { UsersThreeIcon } from "@/components/icons/users-three";
import { XIcon } from "@/components/icons/x";
import { IconButton, Menu, MenuOption } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import { type Beast, bestAttack, breakdown, byId } from "@/lib/bestiary/calc";
import { ignoredInFight } from "@/lib/bestiary/combatant";
import { type Difficulty, difficultyOf } from "@/lib/bestiary/difficulty";
import { measuredLevel, trialCombatants } from "@/lib/bestiary/trial";
import {
  BEAST_STATS,
  type BeastStat,
  clampStat,
  type GroupItem,
  MAX_RECIPE_NAME,
  type Party,
} from "@/lib/bestiary/types";
import { formatNumber } from "@/lib/bestiary/words";
import { NumberInput } from "./number-input";
import { STAT_ICONS } from "./piece-icon";
import { useBestiary } from "./store";
import { TextInput } from "./text-input";
import { TrialFights } from "./trial-fights";
import { DifficultyTag, Field, Segmented, Stepper } from "./ui";

const t = esBestiary;

/**
 * El resultado en vivo: la criatura o el grupo. En angosto queda pegado abajo (descontando el aire del panel) y se
 * despliega; en celular deja libre el rincón del dado flotante.
 */
export function ResultPanel() {
  const store = useBestiary();
  const { lib, draft, beast, resultTab, sheetOpen, setSheetOpen, saved } = store;
  const { group } = draft;
  const showGroup = resultTab === "group";
  const [measured, setMeasured] = useState<{ key: string; level: Difficulty } | null>(null);
  if (!showGroup && !beast) return null;
  const inGroup = group.items.reduce((sum, one) => sum + one.count, 0);
  const items: GroupItem[] = showGroup
    ? group.items
    : [{ recipe: draft.recipe, count: draft.count }];
  // Lo medido con peleas le gana a la estimación mientras no cambie nada de lo que peleó
  const fighters = store.canSimulate ? trialCombatants(lib, items, draft.party) : null;
  const trialKey = JSON.stringify([fighters, draft.party]);
  const level = measured?.key === trialKey ? measured.level : difficultyOf(lib, items, draft.party);
  const difficulty = (
    <DifficultyBlock level={level} items={items}>
      {store.canSimulate && items.length > 0 && (
        <TrialFights
          key={trialKey}
          combatants={fighters}
          party={draft.party}
          onResult={(result) => setMeasured({ key: trialKey, level: measuredLevel(result) })}
        />
      )}
    </DifficultyBlock>
  );
  const isSaved = showGroup
    ? byId(saved.groups, draft.groupId) !== undefined
    : byId(saved.combos, draft.comboId) !== undefined;

  return (
    <aside
      aria-label={t.result.title}
      className="bg-wiki-canvas border-wiki-glass-line-strong shadow-pop rounded-wiki-panel pane-duo:max-h-[calc(100dvh-16rem)] pane-lg:max-h-[calc(100dvh-13.25rem)] pane-duo:col-start-2 pane-duo:row-span-2 pane-duo:row-start-1 pane-xl:col-start-3 pane-xl:row-span-1 pane-duo:border-wiki-glass-line pane-duo:bg-wiki-glass pane-duo:shadow-none pane-duo:sticky pane-duo:top-0 pane-duo:bottom-auto sticky -bottom-8 z-30 flex max-h-[calc(100dvh-19.5rem)] min-w-0 flex-col border"
    >
      <button
        type="button"
        aria-expanded={sheetOpen}
        aria-label={sheetOpen ? t.result.shut : t.result.open}
        onClick={() => setSheetOpen(!sheetOpen)}
        className={`pane-duo:hidden flex min-h-14 w-full shrink-0 items-center gap-2.5 py-1.5 pr-3.5 pl-3.5 text-left max-md:pr-20 ${sheetOpen ? "border-wiki-line border-b" : ""}`}
      >
        <span className="min-w-0 flex-1 leading-snug">
          <b className="block truncate">
            {sheetOpen
              ? t.result.title
              : showGroup || !beast
                ? group.name || t.result.groupNoName
                : beast.name}
          </b>
          {!sheetOpen && (
            <span className="text-wiki-muted block text-[13px]">
              {showGroup || !beast
                ? t.creatures(inGroup)
                : t.result.summary(
                    formatNumber(beast.stats.hp.value),
                    formatNumber(bestAttack(beast)),
                  )}
            </span>
          )}
        </span>
        {!sheetOpen && <DifficultyTag level={level} />}
        {sheetOpen ? <CaretDownIcon size={18} /> : <CaretUpIcon size={18} />}
      </button>

      <div className={`pane-duo:flex min-h-0 flex-1 flex-col ${sheetOpen ? "flex" : "hidden"}`}>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3.5">
          {inGroup > 0 && beast && (
            <Segmented
              label={t.result.title}
              options={[
                ["creature", t.result.creature],
                ["group", t.result.group(inGroup)],
              ]}
              value={resultTab}
              onChange={store.setResultTab}
            />
          )}
          {showGroup || !beast ? (
            <GroupBody>{difficulty}</GroupBody>
          ) : (
            <CreatureBody beast={beast}>{difficulty}</CreatureBody>
          )}
        </div>
        <div className="border-wiki-line flex shrink-0 flex-wrap items-center gap-1.5 border-t p-3 max-md:pr-20">
          {store.canSimulate ? (
            <button
              type="button"
              className="btn btn-primary flex-[1_0_100%]"
              onClick={() => store.askSimulate(items)}
            >
              <SwordIcon size={18} />
              {t.result.simulate}
            </button>
          ) : (
            <p className="text-wiki-muted flex-[1_0_100%] text-[13px]">
              {t.result.simulateOff}{" "}
              <Link
                href={`/w/${store.worldSlug}/ajustes?s=reglas`}
                className="text-wiki-link underline underline-offset-2"
              >
                {t.result.simulateOffLink}
              </Link>
              .
            </p>
          )}
          {store.playthroughs.length > 0 && (
            <button
              type="button"
              className="btn flex-[1_0_100%]"
              disabled={items.length === 0}
              onClick={() => store.askPlace(items)}
            >
              <FlagIcon size={18} />
              {t.result.place}
            </button>
          )}
          <button
            type="button"
            className="btn flex-1"
            disabled={store.busy}
            onClick={() => (showGroup ? store.saveGroup() : store.saveCombo())}
          >
            <BookmarkSimpleIcon size={18} />
            {isSaved ? t.result.saveChanges : t.result.save}
          </button>
          <Menu label={t.more} trigger={<DotsThreeIcon size={20} />} align="right" up>
            {showGroup ? (
              <>
                {isSaved && (
                  <MenuOption icon={CopyIcon} onClick={() => store.saveGroup(true)}>
                    {t.result.saveGroupAsNew}
                  </MenuOption>
                )}
                <MenuOption icon={EraserIcon} onClick={store.emptyTheGroup}>
                  {t.result.emptyGroup}
                </MenuOption>
              </>
            ) : (
              <>
                <MenuOption
                  icon={PawPrintIcon}
                  onClick={() => store.convertToSpecies(draft.recipe)}
                >
                  {t.result.toSpecies}
                </MenuOption>
                {isSaved && (
                  <MenuOption icon={CopyIcon} onClick={() => store.saveCombo(true)}>
                    {t.result.saveAsNew}
                  </MenuOption>
                )}
                <MenuOption icon={EraserIcon} onClick={store.restart}>
                  {t.resume.restart}
                </MenuOption>
              </>
            )}
          </Menu>
        </div>
      </div>
    </aside>
  );
}

/** La etiqueta, contra quién se compara, las peleas de prueba y lo que ninguna de las dos cuenta. */
function DifficultyBlock({
  level,
  items,
  children,
}: {
  level: Difficulty;
  items: GroupItem[];
  children: ReactNode;
}) {
  const { lib } = useBestiary();
  const ignored = ignoredInFight(lib, items);
  return (
    <div className="flex flex-col gap-2">
      <DifficultyLine level={level} />
      {children}
      {ignored.length > 0 && (
        <p className="text-wiki-muted text-[13px] leading-snug">
          {t.trial.ignored(ignored.join(", "))}
        </p>
      )}
    </div>
  );
}

function DifficultyLine({ level }: { level: Difficulty }) {
  const { draft, setDraft } = useBestiary();
  const { party } = draft;
  const fields: [keyof Party, string][] = [
    ["count", t.result.partyCount],
    ["hp", t.result.partyHp],
    ["dmg", t.result.partyDmg],
  ];
  return (
    <div className="flex items-center gap-2">
      <DifficultyTag level={level} />
      <Menu
        label={t.result.against(t.characters(party.count))}
        keepOpen
        triggerClass="text-wiki-muted hover:text-wiki-text decoration-wiki-glass-line-strong min-h-11 text-[13px] underline underline-offset-4 md:min-h-8"
        trigger={t.result.against(t.characters(party.count))}
      >
        <div className="flex w-56 flex-col gap-3 p-2 whitespace-normal">
          <p className="text-wiki-muted text-[13px] leading-snug">{t.result.partyHint}</p>
          {fields.map(([key, label]) => (
            <Field key={key} label={label}>
              <NumberInput
                value={party[key]}
                onSave={(value) =>
                  setDraft((current) => ({
                    party: {
                      ...current.party,
                      [key]: Math.min(9999, Math.max(1, Math.round(value))),
                    },
                  }))
                }
              />
            </Field>
          ))}
        </div>
      </Menu>
    </div>
  );
}

function CreatureBody({ beast, children }: { beast: Beast; children: ReactNode }) {
  const store = useBestiary();
  const { draft, setRecipe, setDraft } = store;
  const [open, setOpen] = useState<BeastStat | null>(null);
  const [zeros, setZeros] = useState(false);
  const { recipe, count } = draft;
  const shown = BEAST_STATS.filter(
    (stat) => zeros || beast.stats[stat].value > 0 || beast.stats[stat].steps.length > 0,
  );
  return (
    <>
      <div className="flex items-start gap-1">
        <TextInput
          multiline
          label={t.result.name}
          value={beast.name}
          maxLength={MAX_RECIPE_NAME}
          onSave={(name) => setRecipe((current) => ({ ...current, name }))}
          className="font-display hover:border-wiki-glass-line-strong rounded-wiki -ml-1.5 field-sizing-content min-h-11 w-full min-w-0 resize-none overflow-hidden border border-transparent bg-transparent px-1.5 py-1 text-[23px] leading-tight font-bold focus:border-(--wiki-focus) md:min-h-9"
        />
        {recipe.name && (
          <IconButton
            icon={ArrowCounterClockwiseIcon}
            label={t.result.autoName}
            iconSize={18}
            onClick={() => setRecipe((current) => ({ ...current, name: "" }))}
          />
        )}
      </div>
      {children}
      <div className="border-wiki-line border-t">
        {shown.map((stat) => (
          <StatRow
            key={stat}
            stat={stat}
            beast={beast}
            open={open === stat}
            onToggle={() => setOpen(open === stat ? null : stat)}
          />
        ))}
        {(shown.length < BEAST_STATS.length || zeros) && !zeros && (
          <button
            type="button"
            className="btn btn-quiet btn-sm mt-1"
            onClick={() => setZeros(true)}
          >
            {t.result.seeZeros}
          </button>
        )}
      </div>
      {(beast.abilities.length > 0 || beast.rules.length > 0) && (
        <ul className="text-wiki-soft flex flex-col gap-1.5 text-sm leading-snug">
          {beast.abilities.map((one) => (
            <li key={one.id}>
              <b className="text-wiki-text">{one.name}</b> {one.text}
            </li>
          ))}
          {beast.rules.map((rule) => (
            <li key={`${rule.from} ${rule.text}`}>
              <b className="text-wiki-text">{rule.from}</b> {rule.text}
            </li>
          ))}
        </ul>
      )}
      <Extras
        key={beast.species.id}
        fights={beast.fights}
        loot={beast.loot}
        onSave={(change) => setRecipe((current) => ({ ...current, ...change }))}
      >
        {beast.species.description && (
          <p className="text-wiki-soft text-sm leading-snug">{beast.species.description}</p>
        )}
        {beast.species.weakness && (
          <p className="text-wiki-soft text-sm leading-snug">
            <b className="text-wiki-text">{t.result.weakness}</b> {beast.species.weakness}
          </p>
        )}
      </Extras>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>{t.result.count}</span>
        <Stepper
          label={t.result.count}
          value={count}
          onChange={(next) => setDraft(() => ({ count: next }))}
        />
        <button type="button" className="btn btn-sm ml-auto" onClick={store.addCurrentToGroup}>
          <UsersThreeIcon size={16} />
          {t.result.addToGroup}
        </button>
      </div>
      {count > 1 && (
        <p className="text-wiki-muted text-[13px]">
          {t.result.copies(copyNames(beast.name, count))}
        </p>
      )}
    </>
  );
}

/** «Goblin 1, 2, 3, 4… 9». */
const copyNames = (name: string, count: number) =>
  `${name} ${Array.from({ length: Math.min(count, 4) }, (_, i) => i + 1).join(", ")}${
    count > 4 ? `… ${count}` : ""
  }`;

function StatRow({
  stat,
  beast,
  open,
  onToggle,
}: {
  stat: BeastStat;
  beast: Beast;
  open: boolean;
  onToggle: () => void;
}) {
  const { lib, setRecipe, changeBase, editPiece, notify } = useBestiary();
  const result = beast.stats[stat];
  const { species } = beast;
  const Icon = STAT_ICONS[stat];
  const touched = result.steps.length > 0 || result.adjusted;
  const steps = breakdown(result);
  // Una pieza puede cambiar el mismo número dos veces (el equipo y su material): un solo botón
  const sources = result.steps.flatMap(({ kind, id }, index) => {
    const piece = kind === "gear" ? byId(lib.gear, id) : byId(lib.modifier, id);
    return piece && result.steps.findIndex((one) => one.id === id) === index ? [piece] : [];
  });
  const setOnce = (value: number) =>
    setRecipe((current) => {
      const rest = { ...current.adjust };
      delete rest[stat];
      const next = clampStat(stat, value);
      return {
        ...current,
        adjust: next === result.computed ? rest : { ...rest, [stat]: next },
      };
    });
  return (
    <div className={`border-wiki-line border-b ${open ? "bg-wiki-hover" : ""}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="hover:bg-wiki-hover grid min-h-11 w-full grid-cols-[18px_auto_minmax(0,1fr)_auto] items-center gap-2 px-1.5 text-left text-sm md:min-h-[34px]"
      >
        <Icon size={16} className="text-wiki-muted" />
        <span>{t.stats[stat]}</span>
        <span className="text-wiki-muted truncate text-right text-[13px]">
          {open ? "" : result.adjusted ? t.result.byHand : result.steps.length ? steps : ""}
        </span>
        <b
          className={`min-w-7 text-right text-base tabular-nums ${touched ? "text-wiki-accent" : ""}`}
        >
          {formatNumber(result.value)}
        </b>
      </button>
      {open && (
        <div className="flex flex-col items-start gap-2 px-2.5 pt-1 pb-3">
          <p className="text-wiki-soft text-sm">
            {t.result.equation(t.stats[stat], formatNumber(result.computed), steps)}
            {result.rounded ? t.result.rounded : ""}
          </p>
          {sources.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {sources.map((piece) => (
                <button
                  key={piece.id}
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => editPiece(piece)}
                >
                  <PencilSimpleIcon size={14} />
                  {piece.name}
                </button>
              ))}
            </div>
          )}
          <div className="grid w-full grid-cols-2 items-end gap-2">
            <Field label={t.result.once}>
              <NumberInput value={result.value} onSave={setOnce} />
            </Field>
            <Field label={t.result.always(species.name)}>
              <NumberInput
                value={result.base}
                onSave={async (value) => {
                  if (!(await changeBase(species, stat, value))) return;
                  const saved = formatNumber(clampStat(stat, value));
                  notify(t.result.changedEverywhere(t.stats[stat], species.name, saved));
                }}
              />
            </Field>
          </div>
          {result.adjusted && (
            <button type="button" className="btn btn-sm" onClick={() => setOnce(result.computed)}>
              <ArrowCounterClockwiseIcon size={14} />
              {t.result.backTo(formatNumber(result.computed))}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Cómo pelea y botín, a un clic. */
function Extras({
  fights,
  loot,
  onSave,
  children,
}: {
  fights: string;
  loot: string;
  onSave: (change: { fights: string } | { loot: string }) => void;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button
        type="button"
        aria-expanded={false}
        className="btn btn-quiet btn-sm self-start"
        onClick={() => setOpen(true)}
      >
        <NotePencilIcon size={16} />
        {t.result.about}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {children}
      <Field label={t.result.fights}>
        <TextInput value={fights} maxLength={300} onSave={(value) => onSave({ fights: value })} />
      </Field>
      <Field label={t.result.loot}>
        <TextInput value={loot} maxLength={300} onSave={(value) => onSave({ loot: value })} />
      </Field>
    </div>
  );
}

function GroupBody({ children }: { children: ReactNode }) {
  const { draft, setGroup, nameOf } = useBestiary();
  const { group } = draft;
  return (
    <>
      <TextInput
        label={t.result.groupName}
        placeholder={t.result.groupName}
        value={group.name}
        maxLength={60}
        onSave={(name) => setGroup((current) => ({ ...current, name }))}
      />
      <ul className="flex flex-col">
        {group.items.map((item, index) => {
          const name = nameOf(item.recipe);
          return (
            <li
              key={index}
              className="border-wiki-line flex items-center gap-1.5 border-b py-1.5 text-sm"
            >
              <span className="min-w-0 flex-1">{name}</span>
              <Stepper
                label={t.result.groupCount(name)}
                value={item.count}
                onChange={(count) =>
                  setGroup((current) => ({
                    ...current,
                    items: current.items.map((one, i) => (i === index ? { ...one, count } : one)),
                  }))
                }
              />
              <IconButton
                icon={XIcon}
                label={t.result.removeFromGroup(name)}
                iconSize={16}
                onClick={() =>
                  setGroup((current) => ({
                    ...current,
                    items: current.items.filter((_, i) => i !== index),
                  }))
                }
              />
            </li>
          );
        })}
      </ul>
      {children}
      <Extras
        fights={group.fights}
        loot={group.loot}
        onSave={(change) => setGroup((current) => ({ ...current, ...change }))}
      />
    </>
  );
}
