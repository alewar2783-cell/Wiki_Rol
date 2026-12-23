"use client";

import { type ReactNode, useMemo, useState } from "react";
import { ImageIcon } from "@/components/icons/image";
import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { useImageUpload } from "@/components/editor/use-image-upload";
import { IconButton } from "@/components/shell/ui";
import { esBestiary } from "@/i18n/bestiary";
import { byId, calculate, gearChanges } from "@/lib/bestiary/calc";
import {
  dataOfForm,
  emptyForm,
  NEW,
  newChange,
  type PieceForm,
  type Starter,
  STARTERS,
  statTexts,
} from "@/lib/bestiary/form";
import { usesOf } from "@/lib/bestiary/recipe";
import {
  BEAST_STATS,
  type BeastStat,
  type ChangeOp,
  emptyRecipe,
  MAX_NAME,
  type Piece,
  type PieceDataMap,
  type PieceKind,
} from "@/lib/bestiary/types";
import { feminineOf, formatNumber, genderOf, lowerFirst } from "@/lib/bestiary/words";
import { type CatalogChoice, listAbilitiesToBring } from "@/server/actions/bestiary";
import { changesText } from "./builder-view";
import { CoverView, thumbUrl, toneStyle } from "./piece-icon";
import { type EditorRequest, useBestiary } from "./store";
import {
  areaClass,
  chipClass,
  Field,
  inputClass,
  Modal,
  quietChipClass,
  Segmented,
  selectClass,
} from "./ui";

const t = esBestiary.editor;
const all = esBestiary;

type Set = (change: Partial<PieceForm>) => void;
type PartProps = { form: PieceForm; set: Set };

/** Crear o editar una pieza de cualquiera de las siete clases. */
export function PieceEditor({ request }: { request: EditorRequest }) {
  const store = useBestiary();
  const { lib, saved, draft } = store;
  const [form, setForm] = useState(request.form);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isNew = request.id === null;
  const { kind } = form;
  const set: Set = (change) => {
    setError(null);
    setForm((current) => ({ ...current, ...change }));
  };
  const switchKind = (next: PieceKind) =>
    setForm((current) => ({ ...emptyForm(next, lib, draft.recipe), name: current.name }));

  const submit = async () => {
    if (saving) return;
    setSaving(true);
    const problem = await store.submitEditor(request, form);
    // (guardado: esta ventana ya no está)
    if (problem) {
      setError(problem);
      setSaving(false);
    }
  };
  const piece = isNew
    ? null
    : ((lib[kind] as Piece[]).find((one) => one.id === request.id) ?? null);
  const uses = piece ? usesOf(lib, saved, kind, piece.id, "").length : 0;
  const puts = request.use && isNew && kind !== "type" && kind !== "group";

  return (
    <Modal
      title={isNew ? t.create(all.kinds[kind]) : request.title}
      returnTo={request.returnTo}
      onSubmit={submit}
      onClose={() =>
        store.closeEditor(request, form, JSON.stringify(form) !== JSON.stringify(request.form))
      }
      footer={
        <>
          {piece && (
            <button
              type="button"
              className="btn btn-danger"
              disabled={saving}
              onClick={() => store.askRemove(piece)}
            >
              {all.remove.confirm}
            </button>
          )}
          <span className="text-wiki-muted min-w-0 flex-1 text-[13px]">
            {uses > 0 && t.usedIn(uses)}
          </span>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? t.saving : !isNew ? t.save : puts ? t.createAndUse : t.createButton}
          </button>
        </>
      }
    >
      {isNew && (kind === "gear" || kind === "material") && (
        <Segmented
          label={t.which}
          value={kind}
          onChange={switchKind}
          options={[
            ["gear", t.gearOrMaterial.gear],
            ["material", t.gearOrMaterial.material],
          ]}
        />
      )}
      {isNew && (kind === "type" || kind === "group") && (
        <Segmented
          label={t.which}
          value={kind}
          onChange={switchKind}
          options={[
            ["type", t.typeOrGroup.type],
            ["group", t.typeOrGroup.group],
          ]}
        />
      )}
      <Field label={t.name}>
        <input
          data-autofocus
          autoComplete="off"
          className={inputClass}
          maxLength={MAX_NAME}
          placeholder={t.example(t.examples[kind])}
          value={form.name}
          onChange={(event) => set({ name: event.target.value })}
        />
      </Field>
      {kind === "species" && (
        <SpeciesPart form={form} set={set} starters={isNew && !request.fixed} />
      )}
      {kind === "modifier" && <ModifierPart form={form} set={set} />}
      {kind === "gear" && <GearPart form={form} set={set} />}
      {kind === "material" && <MaterialPart form={form} set={set} />}
      {kind === "ability" && <AbilityPart form={form} set={set} />}
      {kind === "type" && (
        <Field group label={t.color}>
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((tone) => (
              <button
                key={tone}
                type="button"
                aria-label={t.colorN(tone)}
                aria-pressed={form.tone === tone}
                style={toneStyle(tone)}
                onClick={() => set({ tone })}
                className="aria-pressed:outline-wiki-text size-11 rounded-full border-4 border-transparent bg-(--tone) bg-clip-padding aria-pressed:outline-2 md:size-9"
              />
            ))}
          </div>
        </Field>
      )}
      {kind === "group" && (
        <Field group label={t.howMany}>
          <Segmented
            label={t.howMany}
            value={form.single ? "one" : "many"}
            onChange={(value) => set({ single: value === "one" })}
            options={[
              ["one", t.justOne],
              ["many", t.asManyAsYouWant],
            ]}
          />
        </Field>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
    </Modal>
  );
}

const More = ({
  title,
  open,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) => (
  <details open={open}>
    <summary className="text-wiki-link flex min-h-11 cursor-pointer items-center text-sm font-semibold md:min-h-8">
      {title}
    </summary>
    <div className="flex flex-col gap-4 pt-2">{children}</div>
  </details>
);

function TextField({
  label,
  hint,
  value,
  onChange,
  maxLength = 300,
  placeholder = t.oneLine,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <input
        autoComplete="off"
        className={inputClass}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** El nombre de lo que se crea ahí mismo, desde un desplegable. */
const NewName = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) => (
  <input
    autoFocus
    aria-label={label}
    placeholder={label}
    autoComplete="off"
    maxLength={MAX_NAME}
    className={inputClass}
    value={value}
    onChange={(event) => onChange(event.target.value)}
  />
);

function SpeciesPart({ form, set, starters }: PartProps & { starters: boolean }) {
  const { lib, worldId, worldSlug, ensurePiece } = useBestiary();
  const { upload, uploading, error } = useImageUpload(worldId);
  const [adding, setAdding] = useState<string | null>(null);
  const type = byId(lib.type, form.typeId);
  const starter = (Object.keys(STARTERS) as Starter[]).find(
    (key) => JSON.stringify(statTexts(STARTERS[key])) === JSON.stringify(form.stats),
  );
  const addNew = async () => {
    const name = adding?.trim();
    if (!name) return;
    const ability = await ensurePiece("ability", name);
    if (!ability) return;
    setAdding(null);
    if (!form.abilities.includes(ability.id)) set({ abilities: [...form.abilities, ability.id] });
  };
  return (
    <>
      <Field group label={t.type}>
        <select
          aria-label={t.type}
          className={selectClass}
          value={form.typeId}
          onChange={(event) => set({ typeId: event.target.value })}
        >
          {lib.type.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
          <option value="">{all.noType}</option>
          <option value={NEW}>{t.createNew.type}</option>
        </select>
        {form.typeId === NEW && (
          <NewName
            label={t.newNameOf.type}
            value={form.newType}
            onChange={(newType) => set({ newType })}
          />
        )}
      </Field>
      {starters && (
        <Field group label={t.startFrom}>
          <Segmented
            label={t.startFrom}
            value={starter ?? null}
            onChange={(key) => set({ stats: statTexts(STARTERS[key]) })}
            options={(Object.keys(STARTERS) as Starter[]).map(
              (key) => [key, t.starters[key]] as const,
            )}
          />
          {lib.species.length > 0 && (
            <select
              aria-label={t.copyFrom}
              className={selectClass}
              value=""
              onChange={(event) => {
                const from = byId(lib.species, event.target.value);
                if (!from) return;
                set({
                  stats: statTexts(from.stats),
                  abilities: from.abilities.filter((id) => byId(lib.ability, id)),
                  typeId: byId(lib.type, from.typeId)?.id ?? "",
                });
              }}
            >
              <option value="">{t.copyFrom}</option>
              {lib.species.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field group label={t.image} hint={t.imageHint}>
        <div className="flex items-center gap-2">
          <CoverView
            image={thumbUrl(worldSlug, form.image)}
            icon={form.icon ?? type?.icon ?? null}
            tone={type?.tone ?? 8}
            iconSize={26}
            className="rounded-wiki h-14 w-20 shrink-0"
          />
          <label className="btn btn-sm focus-within:outline-2">
            <ImageIcon size={16} />
            {uploading ? t.uploading : form.image ? t.changeImage : t.pickImage}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploading}
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                const image = await upload(file);
                if (image) set({ image: image.assetId });
              }}
            />
          </label>
          {form.image && (
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => set({ image: null })}
            >
              {t.removeImage}
            </button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-wiki-danger text-sm">
            {error}
          </p>
        )}
      </Field>
      <Field group label={t.numbers} hint={t.numbersHint}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BEAST_STATS.map((stat) => (
            <label key={stat} className="flex min-w-0 flex-col justify-end gap-1 text-[13px]">
              <span className="text-wiki-muted leading-tight">{all.stats[stat]}</span>
              <input
                inputMode="decimal"
                className={`${inputClass} tabular-nums`}
                value={form.stats[stat]}
                onFocus={(event) => event.target.select()}
                onChange={(event) => set({ stats: { ...form.stats, [stat]: event.target.value } })}
              />
            </label>
          ))}
        </div>
      </Field>
      <Field
        group
        label={t.ownAbilities}
        hint={form.abilities.length > 3 ? t.manyAbilities : undefined}
      >
        {form.abilities.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {form.abilities.map((id) => {
              const name = byId(lib.ability, id)?.name ?? "";
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={t.removeAbility(name)}
                  className={chipClass}
                  onClick={() => set({ abilities: form.abilities.filter((one) => one !== id) })}
                >
                  {name}
                  <XIcon size={12} />
                </button>
              );
            })}
          </div>
        )}
        <select
          aria-label={t.addAbility}
          className={selectClass}
          value={adding === null ? "" : NEW}
          onChange={(event) => {
            const { value } = event.target;
            setAdding(value === NEW ? "" : null);
            if (value && value !== NEW) set({ abilities: [...form.abilities, value] });
          }}
        >
          <option value="">{t.addAbility}</option>
          {lib.ability
            .filter((one) => !form.abilities.includes(one.id))
            .map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          <option value={NEW}>{t.createNew.ability}</option>
        </select>
        {adding !== null && (
          <div
            className="flex gap-2"
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault(); // que no guarde la especie todavía
              addNew();
            }}
          >
            <NewName label={t.newNameOf.ability} value={adding} onChange={setAdding} />
            <button type="button" className="btn shrink-0" onClick={addNew}>
              {t.add}
            </button>
          </div>
        )}
      </Field>
      <More title={t.speciesMore}>
        <Field label={t.description}>
          <textarea
            className={areaClass}
            maxLength={600}
            value={form.description}
            onChange={(event) => set({ description: event.target.value })}
          />
        </Field>
        <TextField
          label={all.result.weakness}
          value={form.weakness}
          onChange={(weakness) => set({ weakness })}
        />
        <TextField
          label={all.result.fights}
          value={form.fights}
          onChange={(fights) => set({ fights })}
        />
        <TextField label={all.result.loot} value={form.loot} onChange={(loot) => set({ loot })} />
        <Field group label={t.gender} hint={t.genderHint}>
          <Segmented
            label={t.gender}
            value={form.gender ?? genderOf(form.name)}
            onChange={(gender) => set({ gender })}
            options={[
              ["m", t.genders.m],
              ["f", t.genders.f],
            ]}
          />
        </Field>
      </More>
    </>
  );
}

const OPS: ChangeOp[] = ["mul", "add", "set"];

function Changes({ form, set, onlyAdd = false }: PartProps & { onlyAdd?: boolean }) {
  const { changes } = form;
  const update = (key: number, change: Partial<PieceForm["changes"][number]>) =>
    set({ changes: changes.map((one) => (one.key === key ? { ...one, ...change } : one)) });
  const add = () => {
    const used = changes.map((one) => one.stat);
    const stat = BEAST_STATS.find((one) => !used.includes(one)) ?? "hp";
    set({ changes: [...changes, newChange(stat, "add", 2)] });
  };
  return (
    <Field group label={t.changes} hint={onlyAdd ? undefined : t.changesHint}>
      {changes.map((change) => (
        <div key={change.key} className="flex items-center gap-1.5">
          <select
            aria-label={t.changeStat}
            className={`${selectClass} flex-[2]`}
            value={change.stat}
            onChange={(event) => update(change.key, { stat: event.target.value as BeastStat })}
          >
            {BEAST_STATS.map((stat) => (
              <option key={stat} value={stat}>
                {all.stats[stat]}
              </option>
            ))}
          </select>
          {onlyAdd ? (
            <span className="text-wiki-muted">+</span>
          ) : (
            <select
              aria-label={t.changeOp}
              className={`${selectClass} flex-[1.4]`}
              value={change.op}
              onChange={(event) => update(change.key, { op: event.target.value as ChangeOp })}
            >
              {OPS.map((op) => (
                <option key={op} value={op}>
                  {t.ops[op]}
                </option>
              ))}
            </select>
          )}
          <input
            // (con teclado de texto: el numérico de iPhone no tiene el signo menos)
            aria-label={t.changeValue}
            className={`${inputClass} flex-1 tabular-nums`}
            value={change.value}
            onFocus={(event) => event.target.select()}
            onChange={(event) => update(change.key, { value: event.target.value })}
          />
          <IconButton
            icon={XIcon}
            label={t.removeChange}
            iconSize={16}
            onClick={() => set({ changes: changes.filter((one) => one.key !== change.key) })}
          />
        </div>
      ))}
      {changes.length < 16 && (
        <button type="button" className="btn btn-quiet btn-sm self-start" onClick={add}>
          <PlusIcon size={14} />
          {t.addChange}
        </button>
      )}
    </Field>
  );
}

const Preview = ({ title, children }: { title: ReactNode; children: ReactNode }) => (
  <div className="border-wiki-glass-line rounded-wiki bg-wiki-control text-wiki-soft flex flex-col gap-1.5 border p-3 text-sm">
    <div className="text-wiki-muted flex items-center gap-2 text-[13px] font-semibold">{title}</div>
    {children}
  </div>
);

/** La pieza del formulario como si ya estuviera guardada; null mientras un número no se entienda. */
function asPiece<K extends "modifier" | "gear" | "material">(
  form: PieceForm,
  kind: K,
): Piece<K> | null {
  const data = dataOfForm(form, { typeId: null, groupId: null, abilityId: null });
  if (!data) return null;
  return {
    id: "preview",
    kind,
    name: form.name.trim() || t.noNameYet,
    hidden: false,
    starred: false,
    baseKey: null,
    position: "",
    ...(data as PieceDataMap[K]),
  } as unknown as Piece<K>;
}

function ModifierPart({ form, set }: PartProps) {
  const { lib, draft } = useBestiary();
  const [speciesId, setSpeciesId] = useState(
    byId(lib.species, draft.recipe.species)?.id ?? lib.species[0]?.id ?? "",
  );
  const preview = useMemo(() => {
    const mod = asPiece(form, "modifier");
    const recipe = emptyRecipe(speciesId);
    const before = calculate(lib, recipe);
    const after =
      mod && calculate({ ...lib, modifier: [...lib.modifier, mod] }, { ...recipe, mods: [mod.id] });
    if (!before || !after) return null;
    const changed = BEAST_STATS.filter(
      (stat) => before.stats[stat].value !== after.stats[stat].value,
    );
    return { before, after, changed };
  }, [lib, form, speciesId]);
  return (
    <>
      <Field group label={t.group}>
        <select
          aria-label={t.group}
          className={selectClass}
          value={form.groupId}
          onChange={(event) => set({ groupId: event.target.value })}
        >
          {lib.group.map((one) => (
            <option key={one.id} value={one.id}>
              {one.single ? one.name : t.asMany(one.name)}
            </option>
          ))}
          <option value="">{all.noGroup}</option>
          <option value={NEW}>{t.createNew.group}</option>
        </select>
        {form.groupId === NEW && (
          <>
            <NewName
              label={t.newNameOf.group}
              value={form.newGroup}
              onChange={(newGroup) => set({ newGroup })}
            />
            <Check
              label={t.single}
              checked={form.newGroupSingle}
              onChange={(newGroupSingle) => set({ newGroupSingle })}
            />
          </>
        )}
      </Field>
      <Changes form={form} set={set} />
      {lib.species.length > 0 && (
        <Preview
          title={
            <>
              <span className="shrink-0">{t.previewIn}</span>
              <select
                aria-label={t.previewSpecies}
                className={selectClass}
                value={speciesId}
                onChange={(event) => setSpeciesId(event.target.value)}
              >
                {lib.species.map((one) => (
                  <option key={one.id} value={one.id}>
                    {one.name}
                  </option>
                ))}
              </select>
            </>
          }
        >
          {preview && (
            <>
              <b className="text-wiki-text">{preview.after.name}</b>
              {preview.changed.length === 0 && <p>{t.noChange}</p>}
              {preview.changed.map((stat) => (
                <p key={stat} className="tabular-nums">
                  {all.stats[stat]} {formatNumber(preview.before.stats[stat].value)} →{" "}
                  <b className="text-wiki-text">{formatNumber(preview.after.stats[stat].value)}</b>
                </p>
              ))}
            </>
          )}
        </Preview>
      )}
      <More title={t.modifierMore} open={Boolean(form.abilityId || form.rule)}>
        <Field group label={t.givesAbility}>
          <select
            aria-label={t.givesAbility}
            className={selectClass}
            value={form.abilityId}
            onChange={(event) => set({ abilityId: event.target.value })}
          >
            <option value="">{t.none}</option>
            {lib.ability.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
            <option value={NEW}>{t.createNew.ability}</option>
          </select>
          {form.abilityId === NEW && (
            <NewName
              label={t.newNameOf.ability}
              value={form.newAbility}
              onChange={(newAbility) => set({ newAbility })}
            />
          )}
        </Field>
        <TextField
          label={t.rule}
          placeholder={t.ruleHint}
          value={form.rule}
          onChange={(rule) => set({ rule })}
        />
        <TextField
          label={t.feminine}
          hint={t.feminineHint}
          maxLength={MAX_NAME}
          placeholder=""
          value={form.feminine ?? feminineOf(form.name)}
          onChange={(feminine) => set({ feminine })}
        />
        <Check label={t.before} checked={form.before} onChange={(before) => set({ before })} />
      </More>
    </>
  );
}

const Check = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm md:min-h-8">
    <input
      type="checkbox"
      className="size-5 accent-(--wiki-accent) md:size-4"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
    {label}
  </label>
);

function GearPart({ form, set }: PartProps) {
  const { lib } = useBestiary();
  const gear = asPiece(form, "gear");
  return (
    <>
      <Changes form={form} set={set} onlyAdd />
      {lib.material.length > 0 && (
        <>
          <Preview title={t.preview}>
            {gear &&
              lib.material.map((material) => (
                <p key={material.id}>
                  {t.previewLine(
                    t.previewOf(lowerFirst(material.name)),
                    changesText(gearChanges(gear, material)) || all.pieces.noEffect,
                  )}
                </p>
              ))}
          </Preview>
          <Field group label={t.common} hint={t.commonHint}>
            <div className="flex flex-wrap gap-1.5">
              {lib.material.map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={form.common.includes(id)}
                  className={chipClass}
                  onClick={() =>
                    set({
                      common: form.common.includes(id)
                        ? form.common.filter((one) => one !== id)
                        : [...form.common, id],
                    })
                  }
                >
                  {name}
                </button>
              ))}
            </div>
          </Field>
        </>
      )}
    </>
  );
}

function MaterialPart({ form, set }: PartProps) {
  const { lib } = useBestiary();
  const material = asPiece(form, "material");
  return (
    <>
      <Field label={t.factor}>
        <input
          inputMode="decimal"
          className={`${inputClass} tabular-nums`}
          value={form.factor}
          onFocus={(event) => event.target.select()}
          onChange={(event) => set({ factor: event.target.value })}
        />
      </Field>
      {form.changes.length > 0 ? (
        <Changes form={form} set={set} onlyAdd />
      ) : (
        <button
          type="button"
          className="btn btn-quiet btn-sm self-start"
          onClick={() => set({ changes: [newChange("dmg", "add", 2)] })}
        >
          <PlusIcon size={14} />
          {t.materialChange}
        </button>
      )}
      <TextField
        label={t.rule}
        placeholder={t.ruleHint}
        value={form.rule}
        onChange={(rule) => set({ rule })}
      />
      <TextField
        label={t.aliases}
        placeholder={t.aliasesHint}
        value={form.aliases}
        onChange={(aliases) => set({ aliases })}
      />
      {lib.gear.length > 0 && (
        <Preview title={t.preview}>
          {material &&
            lib.gear
              .slice(0, 6)
              .map((gear) => (
                <p key={gear.id}>
                  {t.previewLine(
                    gear.name,
                    changesText(gearChanges(gear, material)) || all.pieces.noEffect,
                  )}
                </p>
              ))}
        </Preview>
      )}
    </>
  );
}

function AbilityPart({ form, set }: PartProps) {
  const { worldSlug } = useBestiary();
  const [choices, setChoices] = useState<CatalogChoice[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bring = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listAbilitiesToBring(worldSlug);
      if (result.ok) setChoices(result.abilities);
      else setError(result.error);
    } catch {
      setError(all.errors.generic);
    }
    setLoading(false);
  };
  return (
    <>
      <Field label={t.what}>
        <textarea
          className={areaClass}
          maxLength={1000}
          placeholder={t.whatHint}
          value={form.text}
          onChange={(event) => set({ text: event.target.value })}
        />
      </Field>
      {choices === null ? (
        <button
          type="button"
          disabled={loading}
          className={`${quietChipClass} self-start`}
          onClick={bring}
        >
          {loading ? all.start.loading : t.bring}
        </button>
      ) : choices.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.bringEmpty}</p>
      ) : (
        <Field label={t.bring} hint={t.bringHint}>
          <select
            className={selectClass}
            value=""
            onChange={(event) => {
              const one = byId(choices, event.target.value);
              if (!one) return;
              set({
                name: form.name.trim() || one.name,
                text: one.text || form.text,
                combat: one.combat,
                manaCost: formatNumber(one.manaCost),
                uses: one.uses === null ? "" : String(one.uses),
              });
            }}
          >
            <option value="">{t.bringPick}</option>
            {choices.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <p className="text-wiki-muted text-[13px]">
        {form.combat ? t.inSimulator : t.notInSimulator}
      </p>
      {form.combat && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t.manaCost}>
              <input
                inputMode="numeric"
                className={inputClass}
                value={form.manaCost}
                onChange={(event) => set({ manaCost: event.target.value })}
              />
            </Field>
            <Field label={t.uses}>
              <input
                inputMode="numeric"
                placeholder={t.usesHint}
                className={inputClass}
                value={form.uses}
                onChange={(event) => set({ uses: event.target.value })}
              />
            </Field>
          </div>
          <button
            type="button"
            className="btn btn-quiet btn-sm self-start"
            onClick={() => set({ combat: null })}
          >
            {t.dropCombat}
          </button>
        </>
      )}
    </>
  );
}
