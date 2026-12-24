import { createContext, type ReactNode, use, useMemo, useState } from "react";
import { ItemTypeIcon } from "@/components/character-sheet/inventory/item-type-icon";
import { ResourceIcon } from "@/components/character-sheet/resource-icon";
import { offlineAppText } from "@/i18n/sin-conexion";
import type {
  SheetCopy,
  SheetCopyAbility,
  SheetCopyField,
  SheetCopyItem,
  SheetCopyModule,
  SheetCopyTabBlock,
} from "@/lib/offline/own-copy";
import { sheetNames, valueText } from "@/lib/offline/sheet-changes";
import { attributeRoll } from "@/lib/sheets/attribute-roll";
import { typeLabels } from "@/lib/sheets/item-labels";
import { barColorOf, barColorVar } from "@/lib/sheets/resource-colors";
import { AbilityActions, AddAbility } from "./ability-editor";
import { Blocks, RollContext, RollText, useImage } from "./blocks";
import { Art } from "./cards";
import { type SheetEditing, SheetChanges, useSheetEditing } from "./changing";
import { canChange, FieldEditor } from "./field-editor";
import { AddItem, ItemActions } from "./item-editor";
import { useRolling } from "./rolling";
import { sheetNumbers } from "@/lib/offline/sheet-numbers";

const t = offlineAppText.sheetView;
const { change } = offlineAppText;
type Desk = SheetEditing & { maxes: Record<string, number>; names: ReadonlyMap<string, string> };
const EditingContext = createContext<Desk | null>(null);
const useEditing = () => use(EditingContext)!;

type Part = { name: string; body: ReactNode };

/** La portada y el retrato, como en la cabecera de la web. Sin portada queda el degradado con los colores del tema. */
export function SheetHero({ copy }: { copy: SheetCopy }) {
  const portrait = useImage(copy.portrait);
  return (
    <div className="cabecera">
      <Art id={copy.cover} className="portada" />
      <div className="retrato">
        {portrait ? (
          <img src={portrait} alt={copy.name} />
        ) : (
          <span aria-hidden>{copy.name.charAt(0)}</span>
        )}
      </div>
    </div>
  );
}

// Los mismos nombres que usa la web (identity-chips.tsx): la identidad va en pastillas y el título, en cursiva
const IDENTITY = "identidad";
const EPITHET = "titulo";
const isEpithet = (field: SheetCopyField) => field.key === EPITHET && field.kind === "text";
const epithetOf = (module: SheetCopyModule | undefined) => {
  const text = module?.fields.find(isEpithet)?.value.text;
  const epithet = typeof text === "string" ? text.trim() : "";
  return !epithet || /^[«"“]/.test(epithet) ? epithet : `«${epithet}»`;
};

/** Mi ficha, entera: resumen, habilidades, inventario, las pestañas propias y las notas. Los valores y los objetos se cambian. */
export function SheetReader({ copy: saved }: { copy: SheetCopy }) {
  const editing = useSheetEditing(saved);
  const { copy } = editing;
  const { show, maxes, values } = useMemo(() => sheetNumbers(copy), [copy]);
  const names = useMemo(() => sheetNames(copy), [copy]);
  const desk = useMemo(() => ({ ...editing, maxes, names }), [editing, maxes, names]);
  const { roll } = useRolling();
  const rollHere = useMemo(
    () =>
      saved.readOnly || !roll
        ? null
        : (label: string, formula: string) =>
            roll(
              { participation: saved.participation, name: saved.name, worldName: saved.worldName },
              values,
              { label, formula },
            ),
    [roll, saved, values],
  );
  const [open, setOpen] = useState(0);
  const drawModule = (one: SheetCopyModule) => <Module key={one.id} module={one} show={show} />;
  const shownModules = copy.modules.filter((one) => one.fields.length > 0);
  const identity = shownModules.find((one) => one.key === IDENTITY);
  const epithet = epithetOf(identity);
  // Primero lo que cambia en la partida (vida, maná, estados), como en la columna de la web
  const rest = shownModules.filter((one) => one !== identity);
  const summary = [
    ...rest.filter((one) => one.group === "hud"),
    ...rest.filter((one) => one.group !== "hud"),
  ];
  const parts: Part[] = [
    {
      name: t.summary,
      body: (
        <>
          {copy.temps.length > 0 && (
            <p>
              <strong>{t.effects}: </strong>
              {copy.temps.join(", ")}
            </p>
          )}
          {summary.map(drawModule)}
        </>
      ),
    },
    ...(copy.abilities.length > 0 || editing.wish
      ? [
          {
            name: t.abilities,
            body: (
              <>
                <AddAbility editing={editing} />
                <Abilities all={copy.abilities} order={copy.categories} />
              </>
            ),
          },
        ]
      : []),
    ...(copy.items.length > 0 || editing.wish
      ? [
          {
            name: t.items,
            body: (
              <>
                <AddItem editing={editing} />
                <Items items={copy.items} />
              </>
            ),
          },
        ]
      : []),
    ...copy.tabs.map((tab) => ({
      name: tab.name,
      body: tab.blocks.map((block, index) => (
        <TabBlock key={index} block={block} copy={copy} drawModule={drawModule} />
      )),
    })),
    ...(copy.notes.length > 0 ? [{ name: t.notes, body: <Blocks blocks={copy.notes} /> }] : []),
  ];
  const shown = parts[open] ?? parts[0]!;
  return (
    <EditingContext value={desk}>
      <RollContext value={rollHere}>
        {/* Como en la web: fuera del resumen, solo el nombre */}
        {shown === parts[0] && (
          <>
            {epithet && <p className="epiteto">{epithet}</p>}
            {identity && <Module module={identity} show={show} chips />}
          </>
        )}
        <SheetChanges copy={copy} rows={editing.rows} />
        <nav className="partes" aria-label={t.parts}>
          {parts.map((part, index) => (
            <button
              key={index}
              type="button"
              aria-current={part === shown || undefined}
              onClick={() => setOpen(index)}
            >
              {part.name}
            </button>
          ))}
        </nav>
        <section aria-label={shown.name}>{shown.body}</section>
      </RollContext>
    </EditingContext>
  );
}

/** Lo mismo que en la web: los atributos y los dados. Sin un valor que se vea, no hay con qué tirar. */
const canRoll = (module: SheetCopyModule, { kind, unit }: SheetCopyField, shown: string) =>
  shown !== t.noValue &&
  shown !== t.locked &&
  (kind === "dice" || (kind === "number" && module.group === "stats" && !unit));

function Module({
  module,
  show,
  chips = false,
}: {
  module: SheetCopyModule;
  show: (field: SheetCopyModule["fields"][number]) => string;
  /** La identidad: pastillas en lugar de una tarjeta. */
  chips?: boolean;
}) {
  const { wish, rows, copy } = useEditing();
  const roll = use(RollContext);
  const [changing, setChanging] = useState(false);
  const canEdit = wish !== null && module.fields.some(canChange);
  const asChips = chips && !changing;
  // En las pastillas, lo que está sin escribir no se muestra, y el título ya se lee arriba
  const fields = asChips
    ? module.fields.filter((field) => !isEpithet(field) && show(field) !== t.noValue)
    : module.fields;
  const kindOf = (field: SheetCopyField) =>
    [
      field.kind === "resource"
        ? "recurso"
        : field.kind === "number" || field.kind === "dice"
          ? "cifra"
          : null,
      field.kind === "text" || field.kind === "resource" ? "ancho" : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <section className={asChips ? "identidad" : "panel"} aria-label={module.label}>
      <div className="titulo">
        {!asChips && <h2>{module.label}</h2>}
        {canEdit && (
          <button
            type="button"
            className="suave"
            aria-pressed={changing}
            aria-label={changing ? undefined : change.editThis(module.label)}
            onClick={() => setChanging(!changing)}
          >
            {changing ? change.done : change.edit}
          </button>
        )}
      </div>
      <dl className={asChips ? "pastillas" : changing ? "campos cambiando" : "campos"}>
        {fields.map((field) => (
          <div key={field.key} className={asChips ? undefined : kindOf(field)}>
            <dt>
              {field.kind === "resource" && (
                <ResourceIcon fieldKey={field.key} color={colorOf(field)} />
              )}
              {field.label}
              {rows.some((row) => row.target === field.id) && ` · ${change.unsent}`}
            </dt>
            <dd>
              {changing && wish && canChange(field) ? (
                <FieldEditor field={field} wish={wish} />
              ) : (
                <>
                  <span>{show(field)}</span>
                  <Gauge field={field} />
                  {roll && canRoll(module, field, show(field)) && (
                    <button
                      type="button"
                      className="suave tirar"
                      aria-label={offlineAppText.dice.rollThis(field.label)}
                      onClick={() =>
                        roll(
                          offlineAppText.dice.rollThis(field.label),
                          field.kind === "dice"
                            ? `@${field.key}`
                            : attributeRoll(
                                field.key,
                                copy.modules.flatMap((one) => one.fields),
                              ),
                        )
                      }
                    >
                      {offlineAppText.dice.roll}
                    </button>
                  )}
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const colorOf = (field: SheetCopyField) =>
  barColorVar(barColorOf({ key: field.key, config: field.color ? { color: field.color } : {} }));

/** Con más puestos que estos queda solo el número, como en la web (resource-pips.tsx). */
const MAX_PIPS = 40;

/** Cuánto queda de un recurso: una barra, o un puesto por punto. El número ya está escrito al lado. */
function Gauge({ field }: { field: SheetCopyField }) {
  const { maxes } = useEditing();
  const limit = maxes[field.key] ?? 0;
  const current = typeof field.value.current === "number" ? field.value.current : 0;
  if (field.kind !== "resource" || limit <= 0 || field.display === "counter") return null;
  const color = colorOf(field);
  if (field.display)
    return limit > MAX_PIPS ? null : (
      <span aria-hidden className={`puestos ${field.display === "boxes" ? "casillas" : ""}`}>
        {Array.from({ length: Math.floor(limit) }, (_, index) => (
          <i
            key={index}
            style={index < current ? { background: color, borderColor: color } : undefined}
          />
        ))}
      </span>
    );
  return (
    <span aria-hidden className="medidor">
      <i
        style={{
          width: `${Math.min(100, Math.max(0, (current / limit) * 100))}%`,
          background: `linear-gradient(90deg, color-mix(in srgb, ${color} 40%, var(--wiki-bg)), ${color})`,
        }}
      />
    </span>
  );
}

const Fold = ({
  title,
  detail,
  image,
  icon,
  children,
}: {
  title: string;
  detail: string;
  /** Su imagen: chica al lado del nombre y entera al abrirla. */
  image?: string | undefined;
  /** Lo que va en su lugar si no tiene. */
  icon?: ReactNode;
  children: ReactNode;
}) => (
  <details className="panel ficha">
    <summary>
      {image ? <Art id={image} className="miniatura" /> : icon}
      <span>
        {title} {detail && <span className="nota">{detail}</span>}
      </span>
    </summary>
    {image && <Art id={image} className="lamina" />}
    {children}
  </details>
);

const joined = (parts: (string | null | false)[]) => parts.filter(Boolean).join(" · ");

function Ability({ ability }: { ability: SheetCopyAbility }) {
  const editing = useEditing();
  const { usesMax } = ability;
  return (
    <Fold
      title={ability.name}
      image={ability.image}
      detail={joined([
        ability.isActive && t.active,
        ability.level !== null && t.level(ability.level),
        usesMax !== null && t.uses(ability.usesCurrent ?? usesMax, usesMax),
        editing.rows.some((row) => row.target === ability.id) && change.unsent,
      ])}
    >
      {ability.costs.length > 0 && (
        <p>{t.costs(valueText("costs", ability.costs, editing.names))}</p>
      )}
      {ability.rangeText && <p>{t.range(ability.rangeText)}</p>}
      {ability.description && (
        <p>
          <RollText text={ability.description} />
        </p>
      )}
      <Blocks blocks={ability.notes} />
      <AbilityActions ability={ability} editing={editing} maxes={editing.maxes} />
    </Fold>
  );
}

function Abilities({ all, order }: { all: SheetCopyAbility[]; order: string[] }) {
  const categories = [...new Set([...order, ...all.map((one) => one.category)])].filter(
    (category) => category !== null,
  );
  return [...categories, null].map((category) => {
    const own = all.filter((one) => one.category === category);
    if (own.length === 0) return null;
    return (
      <section key={category ?? ""}>
        <h2>{category ?? t.noCategory}</h2>
        {own.map((ability) => (
          <Ability key={ability.id} ability={ability} />
        ))}
      </section>
    );
  });
}

function Items({ items }: { items: SheetCopyItem[] }) {
  const editing = useEditing();
  const { copy, rows, names } = editing;
  // Lo que lleva puesto, primero; el resto, en su orden
  return [...items]
    .sort((a, b) => Number(b.equipped) - Number(a.equipped))
    .map((item) => (
      <Fold
        key={item.id}
        title={item.quantity === 1 ? item.name : `${item.name} × ${item.quantity}`}
        image={item.image}
        icon={
          <span className="tipo">
            <ItemTypeIcon types={item.types} />
          </span>
        }
        detail={joined([
          item.equipped && (item.slot ? `${t.equipped}: ${names.get(item.slot)}` : t.equipped),
          ...typeLabels(item, copy.itemOptions.graded),
          item.rarity,
          item.uses !== null && t.usesLeft(item.uses),
          rows.some((row) => row.target === item.id) && change.unsent,
        ])}
      >
        {item.description && (
          <p>
            <RollText text={item.description} />
          </p>
        )}
        <Blocks blocks={item.notes} />
        <ItemActions item={item} editing={editing} />
      </Fold>
    ));
}

function TabBlock({
  block,
  copy,
  drawModule,
}: {
  block: SheetCopyTabBlock;
  copy: SheetCopy;
  drawModule: (one: SheetCopyModule) => ReactNode;
}) {
  const body = () => {
    switch (block.kind) {
      case "page":
        return <Blocks blocks={block.blocks} />;
      case "abilities": {
        const { category } = block;
        // Una categoría incluye sus subgrupos («Invocaciones / Permanentes»)
        const own = copy.abilities.filter(
          (one) =>
            category === null ||
            one.category === category ||
            one.category?.startsWith(`${category} / `),
        );
        return own.map((ability) => <Ability key={ability.id} ability={ability} />);
      }
      case "objects": {
        const { itemType } = block;
        const own = copy.items.filter((one) => itemType === null || one.types.includes(itemType));
        return <Items items={own} />;
      }
      case "module": {
        const found = copy.modules.find((one) => one.id === block.moduleId);
        return found ? drawModule(found) : null;
      }
      case "text":
        return (
          <p>
            <RollText text={block.text} />
          </p>
        );
      case "checklist":
        return block.items.map((item, index) => (
          <p key={index} className="item">
            {(item.done ? offlineAppText.todo.done : offlineAppText.todo.pending) + item.text}
          </p>
        ));
      case "counters":
        return block.items.map((item, index) => (
          <p key={index}>{`${item.label}: ${item.value.toLocaleString("es")}`}</p>
        ));
      case "stages":
        return (
          <>
            {block.text && (
              <p>
                <RollText text={block.text} />
              </p>
            )}
            {block.stages.map((stage, index) => (
              <Fold
                key={index}
                title={t.stage(index, stage.name)}
                detail={joined([stage.current && t.currentStage, stage.form, stage.price])}
              >
                {stage.stats.length > 0 && (
                  <p>{stage.stats.map((stat) => `${stat.label}: ${stat.value}`).join(" · ")}</p>
                )}
                {stage.abilities.map((ability, at) => (
                  <p key={at}>
                    <b>{ability.passive ? `${ability.name} (${t.passive})` : ability.name}</b>
                    {ability.text && (
                      <>
                        {": "}
                        <RollText text={ability.text} />
                      </>
                    )}
                  </p>
                ))}
              </Fold>
            ))}
          </>
        );
    }
  };
  return (
    <section>
      {block.title && <h2>{block.title}</h2>}
      {body()}
    </section>
  );
}
