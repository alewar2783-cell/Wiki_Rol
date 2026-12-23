"use client";

import { type ReactNode, useState } from "react";
import { CaretLeftIcon } from "@/components/icons/caret-left";
import { CaretRightIcon } from "@/components/icons/caret-right";
import { PlusIcon } from "@/components/icons/plus";
import { TrashIcon } from "@/components/icons/trash";
import { XIcon } from "@/components/icons/x";
import { LinkedText } from "@/components/links/linked-text";
import { sheetExtras } from "@/i18n/sheet-extras";
import {
  currentStageIndex,
  emptyStage,
  MAX_STAGE_ABILITIES,
  MAX_STAGE_STATS,
  MAX_STAGES,
  type Stage,
  stageAbilities,
  type StagesBlock,
} from "@/lib/sheets/custom-tabs";
import { sheetTile } from "../look";

// El bloque «Etapas»: una invocación que crece. Se elige una etapa para verla y se marca cuál es la actual; cada una
// conserva las habilidades de las anteriores.

const t = sheetExtras.stages;
const box = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";
const control = `${box} h-8 pointer-coarse:h-11`;
const iconButton =
  "text-wiki-muted hover:text-wiki-text hover:bg-wiki-hover rounded-wiki grid size-8 shrink-0 place-items-center disabled:opacity-40 pointer-coarse:size-11";
const addLink =
  "text-wiki-link flex items-center gap-1 self-start text-sm hover:underline pointer-coarse:min-h-11";
const tag = "border-wiki-glass-line rounded-full border px-2 py-0.5 text-xs font-bold";

const newId = () => crypto.randomUUID().slice(0, 8);

const isWritten = (stage: Stage) =>
  Boolean(stage.name || stage.form || stage.price || stage.stats.length || stage.abilities.length);

function AbilityRow({ ability, from }: { ability: Stage["abilities"][number]; from?: ReactNode }) {
  return (
    <li className={`${sheetTile} px-3 py-2`}>
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
        {ability.name}
        {ability.passive && <span className={`${tag} text-wiki-muted`}>{t.passive}</span>}
        {from && <span className="text-wiki-muted ml-auto text-xs font-normal">{from}</span>}
      </p>
      {ability.text && (
        <p className="text-sm break-words whitespace-pre-wrap">
          <LinkedText text={ability.text} />
        </p>
      )}
    </li>
  );
}

function StageEditor({ stage, onChange }: { stage: Stage; onChange: (stage: Stage) => void }) {
  const setStat = (id: string, patch: Partial<Stage["stats"][number]>) =>
    onChange({
      ...stage,
      stats: stage.stats.map((one) => (one.id === id ? { ...one, ...patch } : one)),
    });
  const setAbility = (id: string, patch: Partial<Stage["abilities"][number]>) =>
    onChange({
      ...stage,
      abilities: stage.abilities.map((one) => (one.id === id ? { ...one, ...patch } : one)),
    });
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 pane-md:grid-cols-3">
        {(
          [
            ["name", t.stageName, 80],
            ["form", t.form, 80],
            ["price", t.price, 40],
          ] as const
        ).map(([key, label, max]) => (
          <input
            key={key}
            aria-label={label}
            placeholder={label}
            value={stage[key]}
            maxLength={max}
            onChange={(event) => onChange({ ...stage, [key]: event.target.value })}
            className={control}
          />
        ))}
      </div>
      <div className="flex flex-col gap-1">
        {stage.stats.map((stat) => (
          <div key={stat.id} className="flex max-w-md items-center gap-2">
            <input
              aria-label={t.statLabel}
              placeholder={t.statLabel}
              value={stat.label}
              maxLength={20}
              onChange={(event) => setStat(stat.id, { label: event.target.value })}
              className={`${control} flex-1`}
            />
            <input
              aria-label={t.statValue}
              placeholder={t.statValue}
              value={stat.value}
              maxLength={40}
              onChange={(event) => setStat(stat.id, { value: event.target.value })}
              className={`${control} flex-1`}
            />
            <button
              type="button"
              aria-label={t.removeRow(stat.label)}
              onClick={() =>
                onChange({ ...stage, stats: stage.stats.filter((one) => one.id !== stat.id) })
              }
              className={iconButton}
            >
              <XIcon size={12} aria-hidden />
            </button>
          </div>
        ))}
        {stage.stats.length < MAX_STAGE_STATS && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...stage,
                stats: [...stage.stats, { id: newId(), label: "", value: "" }],
              })
            }
            className={addLink}
          >
            <PlusIcon size={12} aria-hidden /> {t.addStat}
          </button>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {stage.abilities.map((ability) => (
          <div key={ability.id} className={`${sheetTile} flex flex-col gap-1.5 p-2`}>
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label={t.abilityName}
                placeholder={t.abilityName}
                value={ability.name}
                maxLength={120}
                onChange={(event) => setAbility(ability.id, { name: event.target.value })}
                className={`${control} flex-1 font-semibold`}
              />
              <label className="flex items-center gap-1.5 text-sm pointer-coarse:min-h-11">
                <input
                  type="checkbox"
                  checked={ability.passive}
                  onChange={(event) => setAbility(ability.id, { passive: event.target.checked })}
                  className="size-4"
                />
                {t.passive}
              </label>
              <button
                type="button"
                aria-label={t.removeRow(ability.name)}
                onClick={() =>
                  onChange({
                    ...stage,
                    abilities: stage.abilities.filter((one) => one.id !== ability.id),
                  })
                }
                className={iconButton}
              >
                <XIcon size={12} aria-hidden />
              </button>
            </div>
            <textarea
              aria-label={t.abilityText}
              placeholder={t.abilityText}
              value={ability.text}
              rows={2}
              maxLength={1000}
              onChange={(event) => setAbility(ability.id, { text: event.target.value })}
              className={box}
            />
          </div>
        ))}
        {stage.abilities.length < MAX_STAGE_ABILITIES && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...stage,
                abilities: [
                  ...stage.abilities,
                  { id: newId(), name: "", text: "", passive: false },
                ],
              })
            }
            className={addLink}
          >
            <PlusIcon size={12} aria-hidden /> {t.addAbility}
          </button>
        )}
      </div>
    </div>
  );
}

export function StagesBody({
  block,
  canEdit,
  editing,
  onChange,
}: {
  block: StagesBlock;
  canEdit: boolean;
  editing: boolean;
  onChange: (block: StagesBlock) => void;
}) {
  // La que se está mirando; sin elegir, la actual
  const [chosen, setChosen] = useState<string | null>(null);
  const current = currentStageIndex(block);
  const found = block.stages.findIndex((one) => one.id === chosen);
  const index = found >= 0 ? found : current;
  const stage = block.stages[index];
  const { own, kept } = stageAbilities(block, index);
  const move = (step: 1 | -1) => {
    const stages = [...block.stages];
    const other = stages[index + step];
    if (!stage || !other) return;
    stages[index + step] = stage;
    stages[index] = other;
    // Se sigue mirando la misma, y la actual no cambia aunque nunca se haya marcado
    setChosen(stage.id);
    onChange({ ...block, stages, current: block.stages[current]?.id ?? null });
  };

  return (
    <div className="flex flex-col gap-2.5">
      {editing ? (
        <textarea
          aria-label={t.look}
          placeholder={t.look}
          value={block.text}
          rows={2}
          maxLength={1000}
          onChange={(event) => onChange({ ...block, text: event.target.value })}
          className={box}
        />
      ) : (
        block.text && (
          <p className="text-wiki-muted text-sm break-words whitespace-pre-wrap">
            <LinkedText text={block.text} />
          </p>
        )
      )}
      <div role="group" aria-label={t.bar(block.title)} className="flex flex-wrap gap-1.5">
        {block.stages.map((one, at) => (
          <button
            key={one.id}
            type="button"
            aria-pressed={at === index}
            onClick={() => setChosen(one.id)}
            className="border-wiki-glass-line bg-wiki-control text-wiki-muted hover:text-wiki-text aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text aria-pressed:border-wiki-glass-line-strong rounded-wiki min-h-9 border px-2.5 py-1 text-left text-xs font-bold pointer-coarse:min-h-11"
          >
            {t.name(at, one.name)}
            {at === current && <span className="text-wiki-accent block">{t.current}</span>}
          </button>
        ))}
        {editing && block.stages.length < MAX_STAGES && (
          <button
            type="button"
            onClick={() => {
              const added = emptyStage(newId());
              setChosen(added.id);
              onChange({ ...block, stages: [...block.stages, added] });
            }}
            className="btn btn-sm pointer-coarse:min-h-11"
          >
            <PlusIcon size={12} aria-hidden /> {t.add}
          </button>
        )}
      </div>
      {!stage && <p className="text-wiki-muted text-sm">{t.empty}</p>}
      {stage && canEdit && (editing || index !== current) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {index !== current && (
            <button
              type="button"
              onClick={() => onChange({ ...block, current: stage.id })}
              className="btn btn-sm pointer-coarse:min-h-11"
            >
              {t.makeCurrent}
            </button>
          )}
          {editing && (
            <>
              <button
                type="button"
                aria-label={t.before}
                title={t.before}
                disabled={index === 0}
                onClick={() => move(-1)}
                className={iconButton}
              >
                <CaretLeftIcon size={12} aria-hidden />
              </button>
              <button
                type="button"
                aria-label={t.after}
                title={t.after}
                disabled={index === block.stages.length - 1}
                onClick={() => move(1)}
                className={iconButton}
              >
                <CaretRightIcon size={12} aria-hidden />
              </button>
              <button
                type="button"
                aria-label={t.remove}
                title={t.remove}
                onClick={() => {
                  if (isWritten(stage) && !window.confirm(t.removeConfirm)) return;
                  setChosen(null);
                  onChange({
                    ...block,
                    stages: block.stages.filter((one) => one.id !== stage.id),
                    current: index === current ? null : (block.stages[current]?.id ?? null),
                  });
                }}
                className={`${iconButton} text-wiki-danger`}
              >
                <TrashIcon size={14} aria-hidden />
              </button>
            </>
          )}
        </div>
      )}
      {stage &&
        (editing ? (
          <StageEditor
            key={stage.id}
            stage={stage}
            onChange={(next) =>
              onChange({
                ...block,
                stages: block.stages.map((one) => (one.id === next.id ? next : one)),
              })
            }
          />
        ) : (
          <>
            {(stage.name || stage.form || stage.price) && (
              <p className="flex flex-wrap items-center gap-2 text-[15px]">
                <b>{stage.name}</b>
                {stage.form && <span className="text-wiki-muted">({stage.form})</span>}
                {stage.price && <span className={`${tag} ml-auto`}>{stage.price}</span>}
              </p>
            )}
            {stage.stats.length > 0 && (
              <dl className="flex flex-wrap gap-1.5">
                {stage.stats.map((stat) => (
                  <div key={stat.id} className={`${sheetTile} flex gap-1.5 px-2.5 py-1 text-sm`}>
                    <dt className="text-wiki-muted text-xs leading-5 font-bold uppercase">
                      {stat.label}
                    </dt>
                    <dd className="font-bold tabular-nums">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {own.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {own.map((ability) => (
                  <AbilityRow key={ability.id} ability={ability} />
                ))}
              </ul>
            )}
            {kept.length > 0 && (
              <>
                <p className="text-wiki-muted text-xs font-bold">{t.kept}</p>
                <ul className="flex flex-col gap-1.5">
                  {kept.map(({ from, ability }) => (
                    <AbilityRow
                      key={`${from}:${ability.id}`}
                      ability={ability}
                      from={t.keptFrom(from)}
                    />
                  ))}
                </ul>
              </>
            )}
          </>
        ))}
    </div>
  );
}
