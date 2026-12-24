"use client";

import Link from "next/link";
import { useRouter } from "@/components/panels/panel-context";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useSheetEvents } from "@/components/sheet/live-sheet";
import { es } from "@/i18n/es";
import type { PlayerFieldKind, ResourceDisplay } from "@/lib/sheets/definition";
import {
  type Breakdown,
  type EffectLine,
  effectTargets,
  resolveSheetEffects,
  type SheetEffects,
} from "@/lib/sheets/effects";
import {
  abilityCategories,
  type AbilitySummary,
  type CatalogAbility,
  type SheetAbilities,
  type SheetAbility,
} from "@/lib/sheets/abilities";
import { resourceMaxes } from "@/lib/sheets/ability-use";
import { ABILITIES_MODULE, MINIS_MODULE, OBJECTS_MODULE } from "@/lib/sheets/definition";
import { addTab, type CustomBlock, type CustomTab } from "@/lib/sheets/custom-tabs";
import { customTabKey } from "@/lib/sheets/tabs";
import { categoryOptions } from "@/lib/sheets/abilities";
import { BackpackIcon } from "@/components/icons/backpack";
import { SparkleIcon } from "@/components/icons/sparkle";
import { AbilityGroups } from "./abilities/ability-groups";
import { ItemsTable } from "./inventory/items-table";
import {
  type CatalogItem,
  openItemHref,
  type panelState,
  type SheetInventory,
  type SheetItem,
} from "@/lib/sheets/inventory";
import type { MiniCard, WorldMini } from "@/lib/sheets/minis";
import type { NoteAbility } from "@/lib/sheets/note-abilities";
import { fieldDisplay, type SheetField, type SheetView } from "@/lib/sheets/variables";
import { updateAbility } from "@/server/actions/abilities";
import { setEffectLines } from "@/server/actions/effects";
import { restoreMini, updateMini } from "@/server/actions/minis";
import {
  addSheetField,
  changeSheetField,
  deleteSheetField,
  setSheetFieldHidden,
  setSheetModulePublic,
  type SheetOutcome,
  updateSheetField,
} from "@/server/actions/sheets";
import type { ImageInfo } from "@/server/queries/assets";
import type { MiniTemplateOption } from "@/server/queries/minis";
import { NotePencilIcon } from "@/components/icons/note-pencil";
import { AiPanel } from "./ai-panel";
import { AbilitiesTab } from "./abilities/abilities-tab";
import { FavoriteAbilities } from "./abilities/favorite-abilities";
import { useAbilityUse } from "./abilities/use-ability";
import { UseConfirmDialog } from "./abilities/use-confirm-dialog";
import { AbilityPanel, type AbilityChange } from "./abilities/ability-panel";
import { SheetRecipe } from "./effects/sheet-recipe";
import { BreakdownDialog } from "./effects/breakdown-dialog";
import { InventoryTab } from "./inventory/inventory-tab";
import type { SheetImagePickerData } from "./sheet-image-picker";
import { MinisTab } from "./minis/minis-tab";
import { PinnedMinis } from "./minis/pinned-minis";
import { useItemChanges, useItemSaver } from "./inventory/item-changes";
import { SheetItemPanel } from "./inventory/item-panel";
import type { FieldActions, FieldPatch } from "./sheet-field";
import { SectionHeading } from "./fold-section";
import { SheetHud } from "./sheet-hud";
import { type ModuleContext, SheetModuleView } from "./sheet-module";
import { CustomTabView } from "./custom-tabs/custom-tab";
import { useCustomTabs } from "./custom-tabs/use-custom-tabs";
import { useSheetLayout } from "./use-sheet-layout";
import { useSheetArrangement } from "./use-sheet-arrangement";
import { HiddenList } from "./arrange-tools";
import { FieldChangesButton, useFieldChanges } from "./field-changes";
import { isOwnField } from "@/lib/sheets/field-changes";
import { applyArrangement, areaModules, chooseField } from "@/lib/sheets/arrangement";
import { type SheetDetail, SheetTabs, showSheetTab, useSummaryShown } from "./sheet-tabs";
import type { SheetTabKey } from "@/lib/sheets/tabs";
import { sheetImportPath, sheetPath } from "@/lib/sheet-path";
import { type GalleryImage, InfoTab } from "./info-tab";
import type { PageAnchor } from "@/lib/boards/types";
import { quickNotes } from "./quick-notes";
import { SheetPins } from "./sheet-pins";
import { SheetSummary, type SummarySection } from "./summary-tab";

// La pantalla de una ficha. Cada cambio se ve al instante y se guarda solo; si la base lo rechaza,
// el campo vuelve al valor anterior y dice por qué. Los cambios de los demás llegan por el aviso en
// tiempo real (sin datos): se vuelve a pedir la ficha y la base da solo lo que quien mira puede ver.

const NO_ITEMS: SheetItem[] = [];
const NO_LINES: EffectLine[] = [];
const NO_ABILITIES: (AbilitySummary | SheetAbility)[] = [];
const NO_MINIS: MiniCard[] = [];
const NO_NOTE_ABILITIES: NoteAbility[] = [];
// A un compañero sin Objetos públicos no le llegan objetos, pero sí las monedas y espacios públicos
const NO_INVENTORY: SheetInventory = {
  items: NO_ITEMS,
  deleted: [],
  incoming: [],
  outgoing: [],
  options: { types: [], rarities: [] },
  mates: [],
};

const NO_GALLERY: GalleryImage[] = [];

function without<T>(all: Record<string, T>, key: string): Record<string, T> {
  const copy = { ...all };
  delete copy[key];
  return copy;
}

const NO_ENTITY_IMAGES: Record<string, ImageInfo> = {};
const NO_TABS: CustomTab[] = [];
const NO_TAB_PAGES: Record<string, ReactNode> = {};
const NO_BARS: string[] = [];
/** La marca, entre las preferencias de la ficha, de que el jugador prendió Mini-fichas. */
const MINIS_TAB_ON = "tab:minifichas";

export function SheetScreen({
  worldSlug,
  sheet,
  portrait,
  cover = null,
  imagePicker = null,
  entityImages = NO_ENTITY_IMAGES,
  barCatalog = NO_BARS,
  locked,
  canEdit,
  isGm,
  journal = null,
  gallery = NO_GALLERY,
  anchors = null,
  sectionImages = {},
  notes,
  inventory,
  effects,
  catalog,
  panel,
  itemPage,
  abilities,
  catalogAbilities,
  abilityPanel,
  abilityPage,
  header,
  minis,
  combatEnabled = false,
  aiFile = null,
  noteAbilities = NO_NOTE_ABILITIES,
  customTabs = NO_TABS,
  tabPages = NO_TAB_PAGES,
  playthroughName = null,
}: {
  /** El nombre de la partida, si quien mira la ve. */
  playthroughName?: string | null;
  worldSlug: string;
  sheet: SheetView;
  portrait: ImageInfo | null;
  /** La imagen ancha de la cabecera; sin ella, un degradado. */
  cover?: ImageInfo | null;
  /** Para elegir el retrato y la portada entre las imágenes de la ficha; nulo si quien mira no puede. */
  imagePicker?: SheetImagePickerData | null;
  /** La imagen de cada habilidad u objeto que tiene una, por su id. */
  entityImages?: Record<string, ImageInfo>;
  /** Las barras del mundo que se suman con un clic (Vida, Maná…). */
  barCatalog?: string[];
  locked: string[];
  canEdit: boolean;
  isGm: boolean;
  /** El cuaderno del diario de este personaje, si quien mira lo escribe. */
  journal?: ReactNode;
  /** Las imágenes de las notas de la ficha (la galería «Aspecto»). */
  gallery?: GalleryImage[];
  /** Lo anclado por el GM en las notas que quien mira ve; nulo: esta ficha no lleva anclas. */
  anchors?: PageAnchor[] | null;
  /** La imagen de cada tarjeta del Resumen, si su página tiene alguna. */
  sectionImages?: Partial<Record<SheetTabKey, GalleryImage>>;
  /** Las notas, si quien mira las puede leer. */
  notes: ReactNode;
  /** Los objetos, si quien mira los puede ver. */
  inventory: SheetInventory | null;
  /** Los efectos (receta, renglones y temporales), si quien mira los puede ver. */
  effects: SheetEffects | null;
  /** Lo que se puede tomar del catálogo. */
  catalog: CatalogItem[];
  /** Qué objeto pide abrir la dirección. */
  panel: ReturnType<typeof panelState<SheetItem>>;
  /** Los bloques del objeto abierto, si tiene página y quien mira la puede leer. */
  itemPage: ReactNode;
  /** Las habilidades, si quien mira las puede ver. */
  abilities: SheetAbilities | null;
  /** Las habilidades del catálogo del mundo que se pueden tomar; nulo si quien mira no puede. */
  catalogAbilities: CatalogAbility[] | null;
  /** Qué habilidad pide abrir la dirección. */
  abilityPanel: ReturnType<typeof panelState<AbilitySummary | SheetAbility>>;
  /** Los bloques de la habilidad abierta, si tiene página y quien mira la puede leer. */
  abilityPage: ReactNode;
  /** Lo de arriba de una mini-ficha (volver, duración y acciones); nulo en una ficha de personaje. */
  header?: ReactNode;
  /** Las mini-fichas del personaje, si quien mira las puede ver (nulo si no). */
  minis?: {
    cards: MiniCard[];
    templates: MiniTemplateOption[];
    images: Record<string, ImageInfo>;
    models: WorldMini[];
  } | null;
  /** El mundo usa el sistema de combate Rolleandou. */
  combatEnabled?: boolean;
  /** El archivo para trabajar la ficha con una IA; solo lo recibe su dueño. */
  aiFile?: string | null;
  /** Las habilidades que llegaron como notas «Habilidad: X» (se leen de las notas, si se ven). */
  noteAbilities?: NoteAbility[];
  /** Las pestañas propias, si quien mira es el dueño o el GM. */
  customTabs?: CustomTab[];
  /** El editor (o la lectura) de cada página de esas pestañas, por id de página. */
  tabPages?: Record<string, ReactNode>;
}) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  useSheetEvents(sheet.pageId, router.refresh, setLive);

  const [pending, setPending] = useState<Record<string, FieldPatch>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  // «Editar»: se ven los ajustes de cada campo, «Público» y «Agregar campo»
  const [arranging, setArranging] = useState(false);
  const [, startTransition] = useTransition();
  // Con − − − seguidos hay varios guardados en camino: lo optimista se quita con el último
  const inFlight = useRef(new Map<string, number>());
  // Ya guardados, pero sin la ficha nueva todavía: otro − ahora contaría desde el valor viejo
  const [settled, setSettled] = useState<string[]>([]);
  const [seenFields, setSeenFields] = useState(sheet.fields);
  // El editor de Notas lee sus bloques una sola vez: si un campo pasó a Notas (o volvió), se arma de nuevo con lo que
  // trae la ficha siguiente
  const [notesMoved, setNotesMoved] = useState(false);
  const [notesVersion, setNotesVersion] = useState(0);
  const onNotesMoved = useCallback(() => setNotesMoved(true), []);
  const fieldChanges = useFieldChanges({ worldSlug, onNotes: onNotesMoved });
  if (seenFields !== sheet.fields) {
    setSeenFields(sheet.fields);
    if (notesMoved) {
      setNotesMoved(false);
      setNotesVersion((version) => version + 1);
    }
    if (settled.length > 0) {
      setSettled([]);
      setPending((all) =>
        Object.fromEntries(Object.entries(all).filter(([id]) => !settled.includes(id))),
      );
    }
  }

  const fields: SheetField[] = useMemo(
    () =>
      sheet.fields.map((field) => {
        const patch = pending[field.id];
        return patch ? { ...field, value: { ...field.value, ...patch } } : field;
      }),
    [sheet.fields, pending],
  );
  const itemChanges = useItemChanges(inventory?.items ?? NO_ITEMS, worldSlug);
  const saveAbility = useCallback(
    (id: string, patch: AbilityChange) => updateAbility({ worldSlug, id, patch }),
    [worldSlug],
  );
  const abilityChanges = useItemSaver<AbilitySummary | SheetAbility, AbilityChange>(
    abilities?.abilities ?? NO_ABILITIES,
    saveAbility,
  );
  const saveMini = useCallback(
    (id: string, patch: { starred: boolean }) => updateMini({ worldSlug, id, patch }),
    [worldSlug],
  );
  const miniChanges = useItemSaver<MiniCard, { starred: boolean }>(
    minis?.cards ?? NO_MINIS,
    saveMini,
  );
  // Prender una habilidad pasiva, como equipar o prender un estado, cambia los números al instante
  const abilityStates = useMemo(
    () =>
      abilityChanges.items.flatMap((one) =>
        "isActive" in one ? [{ id: one.id, isActive: one.isActive }] : [],
      ),
    [abilityChanges.items],
  );
  const targets = useMemo(() => effectTargets(fields), [fields]);
  // Los renglones de cada origen: la misma lista mientras el servidor no mande otra
  const linesBySource = useMemo(() => {
    const map = new Map<string, EffectLine[]>();
    for (const line of effects?.lines ?? []) {
      if (!line.sourceKind || !line.sourceId) continue;
      const key = `${line.sourceKind}:${line.sourceId}`;
      map.set(key, [...(map.get(key) ?? []), line]);
    }
    return map;
  }, [effects]);
  const linesOf = useCallback(
    (kind: "item" | "status" | "temp", id: string) =>
      linesBySource.get(`${kind}:${id}`) ?? NO_LINES,
    [linesBySource],
  );
  const resolved = useMemo(
    () => resolveSheetEffects(fields, locked, effects, itemChanges.items, abilityStates),
    [fields, locked, effects, itemChanges.items, abilityStates],
  );
  const variables = resolved.variables;
  const maxes = useMemo(() => resourceMaxes(fields, variables), [fields, variables]);
  const abilityUse = useAbilityUse({ worldSlug, sheetId: sheet.id, maxes });
  // El desglose abierto se busca por clave: si un efecto cambia mientras se mira, se actualiza solo
  const [openKey, setOpenKey] = useState<string | null>(null);
  const openBreakdown = openKey ? (resolved.breakdowns[openKey] ?? null) : null;

  const setError = useCallback((fieldId: string, message: string | null) => {
    setErrors((all) => (message ? { ...all, [fieldId]: message } : without(all, fieldId)));
  }, []);

  const onChange = useCallback(
    (fieldId: string, patch: FieldPatch) => {
      setError(fieldId, null);
      setPending((all) => ({ ...all, [fieldId]: { ...all[fieldId], ...patch } }));
      setSettled((all) => all.filter((id) => id !== fieldId));
      inFlight.current.set(fieldId, (inFlight.current.get(fieldId) ?? 0) + 1);
      startTransition(async () => {
        const outcome = await changeSheetField({ worldSlug, fieldId, value: patch });
        if (outcome.ok) router.refresh();
        else setError(fieldId, outcome.error);
        const left = (inFlight.current.get(fieldId) ?? 1) - 1;
        inFlight.current.set(fieldId, left);
        if (left > 0) return;
        if (outcome.ok) setSettled((all) => [...all, fieldId]);
        else setPending((all) => without(all, fieldId));
      });
    },
    [router, setError, worldSlug],
  );

  const arrangement = useSheetArrangement(worldSlug, sheet.id);
  const { loaded: arranged, change: rearrange } = arrangement;

  // Lo que no es un valor: se espera a la respuesta y se vuelve a pedir la ficha
  const run = useCallback(
    (task: () => Promise<SheetOutcome>, fieldId?: string) => {
      setGeneralError(null);
      startTransition(async () => {
        const outcome = await task();
        if (outcome.ok) router.refresh();
        else if (fieldId) setError(fieldId, outcome.error);
        else setGeneralError(outcome.error);
      });
    },
    [router, setError],
  );

  const actions: FieldActions = useMemo(
    () => ({
      onChange,
      onError: setError,
      // Sin haber leído el acomodo guardado no se ofrece: un cambio lo pisaría
      ...(arranged
        ? {
            onLook: (fieldId: string, display: ResourceDisplay) =>
              rearrange((current) => chooseField(current, fieldId, { display })),
          }
        : {}),
      onHide: (fieldId, isHidden) =>
        run(() => setSheetFieldHidden({ worldSlug, fieldId, isHidden }), fieldId),
      onDelete: (fieldId) => run(() => deleteSheetField({ worldSlug, fieldId }), fieldId),
      onUpdate: (fieldId, label, formula) =>
        run(
          () =>
            updateSheetField({
              worldSlug,
              fieldId,
              label,
              ...(formula !== undefined ? { formula } : {}),
            }),
          fieldId,
        ),
      onConfigure: (fieldId, label, config) => {
        // El valor de una moneda es del molde: la base lo conserva y rechaza que se lo manden
        const kept = Object.fromEntries(
          Object.entries(config).filter(([key]) => key !== "coin_value"),
        );
        run(() => updateSheetField({ worldSlug, fieldId, label, config: kept }), fieldId);
      },
    }),
    [onChange, run, setError, worldSlug, arranged, rearrange],
  );

  // El acomodo del jugador (orden, formas y lo que sacó de su vista) solo cambia cómo se dibuja
  const view = applyArrangement(sheet.modules, fields, arrangement.data);
  const { fieldsOf } = view;
  const context: ModuleContext = {
    variables,
    effects,
    breakdowns: resolved.breakdowns,
    onOpenBreakdown: (breakdown: Breakdown) => setOpenKey(breakdown.key),
    targets,
    linesOf,
    onSaveEffects: async (kind, id, lines) => {
      const outcome = await setEffectLines({ worldSlug, sourceKind: kind, sourceId: id, lines });
      if (outcome.ok) router.refresh();
      return outcome;
    },
    liveLines: resolved.lines,
    canEdit,
    isGm,
    errors,
    actions,
    arrangement: arranged
      ? {
          data: arrangement.data,
          modules: view.modules,
          fieldsOf,
          change: rearrange,
          onMove: (field, target) => {
            if (!isOwnField(field)) {
              rearrange((current) => chooseField(current, field.id, { module: target.id }));
              return;
            }
            // Lo propio se mueve en la ficha misma, y un lugar elegido antes en la vista ya no vale
            if (arrangement.data.fields[field.id]?.module) {
              rearrange((current) => chooseField(current, field.id, { module: undefined }));
            }
            if (field.moduleId !== target.id) {
              fieldChanges.move(field, {
                id: target.id,
                label: view.modules.find((one) => one.id === target.id)?.label ?? target.label,
              });
            }
          },
          onConvert: (field, kind) => {
            const shown = fieldDisplay(field, variables);
            fieldChanges.convert(field, kind, shown.kind === "value" ? shown.text : "");
          },
          onNotes: notes ? fieldChanges.toNotes : null,
        }
      : undefined,
    onPublic: (moduleId, isPublic) =>
      run(() => setSheetModulePublic({ worldSlug, moduleId, isPublic })),
    barCatalog,
    arranging,
    onAddBar: (moduleId, { label, max, display, color }) =>
      run(() =>
        addSheetField({
          worldSlug,
          moduleId,
          label,
          kind: "resource",
          config: { display, ...(color ? { color } : {}) },
          // Una barra nueva empieza llena
          value: { current: max, max },
        }),
      ),
    onAddBars: (moduleId, bars) =>
      // Una atrás de otra: así quedan en orden de nivel
      run(async () => {
        for (const { label, max, display, color, level } of bars) {
          const outcome = await addSheetField({
            worldSlug,
            moduleId,
            label,
            kind: "resource",
            config: { display, ...(color ? { color } : {}), ...(level ? { level } : {}) },
            value: { current: max, max },
          });
          if (!outcome.ok) return outcome;
        }
        return { ok: true };
      }),
    onAdd: (moduleId, label, kind: PlayerFieldKind, display: ResourceDisplay | null, value) =>
      run(() =>
        addSheetField({
          worldSlug,
          moduleId,
          label,
          kind,
          ...(display ? { config: { display } } : {}),
          ...(value ? { value } : {}),
        }),
      ),
  };

  const custom = useCustomTabs(worldSlug, sheet.id, customTabs);
  // Mini-fichas arranca apagada: se ve si ya hay alguna o si el jugador la prendió
  const tabsLayout = useSheetLayout(sheet.id);
  const minisShown = miniChanges.items.length > 0 || tabsLayout.compact(MINIS_TAB_ON);
  const customLabels = Object.fromEntries(
    custom.tabs.map((tab) => [customTabKey(tab.id), tab.name]),
  );
  // Las Primarias (las que el molde marca para la cabecera) van primero, en grupos
  // Las barras del personaje (Vida, Maná…) con su máximo: van al grupo Básico de las Primarias
  const basics = view.modules
    .filter((module) => module.group === "hud")
    .flatMap((module) => fieldsOf(module.id))
    .filter((field) => field.kind === "resource")
    .map((field) => {
      const display = fieldDisplay(field, variables);
      const max = display.kind === "value" ? (display.text.split("/")[1]?.trim() ?? "") : "";
      return { id: field.id, label: field.label, value: max || "—" };
    });
  const { moduleOrder } = arrangement.data;
  const statsModules = areaModules(view.modules, "stats", moduleOrder);
  // Las Primarias son el primer módulo de stats de la cabecera según el molde, aunque se lo mueva
  const primaryId = areaModules(sheet.modules, "stats").find((module) => module.hud)?.id;
  // Lo que se guarda con ids (imágenes y anclas) lo acomoda solo el dueño: el GM ve cosas ocultas y las delataría
  const ownsArrangement = canEdit && arranged && sheet.viewer === "owner";
  const infoModules = view.modules.filter((module) => module.group === "trasfondo" && !module.hud);
  const trasfondo =
    infoModules.length > 0 ? (
      <InfoTab
        sheetId={sheet.id}
        modules={infoModules}
        fieldsOf={fieldsOf}
        context={context}
        gallery={gallery}
        name={sheet.character.name}
        images={arrangement.data}
        arrangeImages={ownsArrangement ? arrangement.change : undefined}
      />
    ) : null;
  const inventoryModules = sheet.modules.filter((module) => module.group === "inventario");
  const sheetHref = sheetPath(worldSlug, sheet.id);
  const openItem =
    panel.kind === "open"
      ? (itemChanges.items.find((item) => item.id === panel.item.id) ?? panel.item)
      : null;
  // Los renglones del objeto abierto (los anónimos no son de nadie: no entran)
  const openItemId = openItem?.id ?? null;
  const openItemLines = openItemId ? linesOf("item", openItemId) : NO_LINES;
  const abilitiesModule = sheet.modules.find((module) => module.key === ABILITIES_MODULE);
  const minisModule = sheet.modules.find((module) => module.key === MINIS_MODULE);
  const openAbility =
    abilityPanel.kind === "open"
      ? (abilityChanges.items.find((one) => one.id === abilityPanel.item.id) ?? abilityPanel.item)
      : null;

  const sheetCategories = abilities
    ? abilityCategories(
        abilities.categories,
        // (y las que solo están puestas en una habilidad, como las importadas)
        [
          ...abilities.extraCategories,
          ...abilityChanges.items.flatMap((one) => one.category ?? []),
        ],
      )
    : [];
  // Lo de la ficha que un bloque de una pestaña propia puede mostrar
  const renderBlock = (block: CustomBlock): ReactNode => {
    if (block.type === "abilities") {
      return abilities && abilitiesModule ? (
        <AbilityGroups
          sheetId={sheet.id}
          sheetHref={sheetHref}
          abilities={abilityChanges.items}
          categories={sheetCategories}
          root={block.category}
          costContext={{ fields, items: itemChanges.items }}
          use={canEdit ? abilityUse : null}
          onStar={canEdit ? (id, starred) => abilityChanges.change(id, { starred }) : null}
          images={entityImages}
        />
      ) : null;
    }
    if (block.type === "objects") {
      const objects = inventoryModules.find((module) => module.key === OBJECTS_MODULE);
      const type = block.itemType;
      return inventory && objects ? (
        <ItemsTable
          worldSlug={worldSlug}
          sheetId={sheet.id}
          module={objects}
          items={
            type ? itemChanges.items.filter((item) => item.types.includes(type)) : itemChanges.items
          }
          options={inventory.options}
          catalog={catalog}
          context={context}
          change={itemChanges.change}
          invalid={itemChanges.invalid}
          errors={itemChanges.errors}
          images={entityImages}
          allowAdd={!type}
        />
      ) : null;
    }
    if (block.type === "module") {
      const chosen = sheet.modules.find((one) => one.id === block.moduleId);
      return chosen ? (
        <SheetModuleView
          module={chosen}
          fields={fieldsOf(chosen.id)}
          context={context}
          foldIn={sheet.id}
          variant={chosen.group === "stats" && !chosen.hud ? "meters" : "cards"}
        />
      ) : null;
    }
    return null;
  };
  const blockOptions = {
    categories: categoryOptions(sheetCategories),
    itemTypes: inventory?.options.types ?? [],
    modules: sheet.modules
      .filter((module) => fieldsOf(module.id).length > 0)
      .map((module) => ({ id: module.id, label: module.label })),
  };
  const customPanels = Object.fromEntries(
    custom.tabs.map((tab) => [
      customTabKey(tab.id),
      <CustomTabView
        key={tab.id}
        tab={tab}
        canEdit={canEdit}
        custom={custom}
        pages={tabPages}
        renderBlock={renderBlock}
        options={blockOptions}
        onRemoved={() => showSheetTab(sheet.id, "stats")}
      />,
    ]),
  );

  // La habilidad u objeto que pide la dirección: una pestaña más, con su X
  let detail: SheetDetail | null = null;
  if (openAbility && abilities) {
    detail = {
      id: openAbility.id,
      label: openAbility.name,
      icon: SparkleIcon,
      href: `${sheetHref}?habilidad=${openAbility.id}`,
      closeHref: sheetHref,
      content: (
        <AbilityPanel
          key={openAbility.id}
          worldSlug={worldSlug}
          sheetId={sheet.id}
          ability={openAbility}
          closeHref={sheetHref}
          canEdit={canEdit}
          isGm={isGm}
          showPage={sheet.viewer !== "mate"}
          categories={sheetCategories}
          change={abilityChanges.change}
          error={abilityChanges.errors[openAbility.id]}
          page={abilityPage}
          costContext={{ fields, items: itemChanges.items }}
          use={canEdit ? abilityUse : null}
          effects={{ targets, recipe: resolved.recipe }}
          combatEnabled={combatEnabled}
        />
      ),
    };
  } else if (openItem && inventory) {
    detail = {
      id: openItem.id,
      label: openItem.name,
      icon: BackpackIcon,
      href: openItemHref(openItem.id),
      closeHref: sheetHref,
      content: (
        <SheetItemPanel
          key={openItem.id}
          worldSlug={worldSlug}
          item={openItem}
          closeHref={sheetHref}
          canEdit={canEdit}
          isGm={isGm}
          showPage={sheet.viewer !== "mate"}
          options={inventory.options}
          mates={inventory.mates}
          slots={fields.filter((field) => field.kind === "slot")}
          change={itemChanges.change}
          error={itemChanges.errors[openItem.id]}
          page={itemPage}
          effects={effects ? { lines: openItemLines, targets, recipe: effects.recipe } : null}
        />
      ),
    };
  }

  const names = es.sheets.tabs.names;
  const summarySections: SummarySection[] = [
    ...(trasfondo
      ? [
          {
            tab: "trasfondo" as const,
            label: names.trasfondo,
            note: es.sheets.summary.infoNote,
          },
        ]
      : []),
    {
      tab: "stats" as const,
      label: names.stats,
      note: es.sheets.summary.statsNote,
    },
    ...(abilities && abilitiesModule
      ? [
          {
            tab: "habilidades" as const,
            label: names.habilidades,
            note: es.sheets.summary.abilities(abilityChanges.items.length + noteAbilities.length),
          },
        ]
      : []),
    ...(inventoryModules.length > 0
      ? [
          {
            tab: "inventario" as const,
            label: names.inventario,
            note: es.sheets.summary.itemsNote(itemChanges.items.length),
          },
        ]
      : []),
    ...custom.tabs.map((tab) => ({
      tab: customTabKey(tab.id),
      label: tab.name,
      note:
        tab.blocks
          .map((block) => block.title)
          .filter((title) => title !== "" && title !== tab.name)
          .join(", ") || es.sheets.summary.customNote,
    })),
    ...(journal
      ? [{ tab: "diario" as const, label: names.diario, note: es.sheets.summary.journalNote }]
      : []),
    ...(notes
      ? [{ tab: "notas" as const, label: names.notas, note: es.sheets.summary.notes }]
      : []),
  ];

  // La tarjeta de una pestaña propia lleva la imagen de su primera habilidad que tenga una
  const customImages = Object.fromEntries(
    custom.tabs.flatMap((tab) => {
      const roots = tab.blocks.flatMap((block) =>
        block.type === "abilities" ? [block.category] : [],
      );
      const image = abilityChanges.items
        .filter((one) =>
          roots.some((root) => root === null || (one.category ?? "").startsWith(root)),
        )
        .map((one) => entityImages[one.id])
        .find((one) => one !== undefined);
      return image
        ? [[customTabKey(tab.id), { url: image.url, thumbUrl: image.thumbUrl, caption: "" }]]
        : [];
    }),
  );

  const panels: Partial<Record<SheetTabKey, ReactNode>> = {
    resumen: (
      <SheetSummary
        sheetId={sheet.id}
        images={{ ...customImages, ...sectionImages }}
        equipped={itemChanges.items.filter((item) => item.equipped)}
        context={context}
        sections={summarySections}
        slotLabels={Object.fromEntries(
          fields.filter((field) => field.kind === "slot").map((field) => [field.key, field.label]),
        )}
        quick={quickNotes(abilities ? abilityChanges.items : [], noteAbilities)}
      />
    ),
    ...(trasfondo ? { trasfondo } : {}),
    stats:
      statsModules.length > 0 ? (
        <div className="flex flex-col gap-[26px]">
          {statsModules.map((module) => (
            <SheetModuleView
              key={module.id}
              module={module}
              fields={fieldsOf(module.id)}
              context={context}
              foldIn={sheet.id}
              // Las Primarias son una sola; otro módulo de la cabecera (Atributos) va con su nombre
              variant={!module.hud ? "meters" : module.id === primaryId ? "primary" : "cards"}
              basics={module.id === primaryId ? basics : undefined}
            />
          ))}
        </div>
      ) : (
        <p className="text-wiki-muted text-sm">{es.sheets.tabs.noStats}</p>
      ),
    ...(inventoryModules.length > 0
      ? {
          inventario: (
            <InventoryTab
              worldSlug={worldSlug}
              sheetId={sheet.id}
              modules={inventoryModules}
              fields={fields}
              inventory={inventory ?? NO_INVENTORY}
              items={itemChanges.items}
              catalog={catalog}
              itemErrors={itemChanges.errors}
              change={itemChanges.change}
              invalid={itemChanges.invalid}
              context={context}
              images={entityImages}
              figure={portrait}
            />
          ),
        }
      : {}),
    ...(abilities && abilitiesModule
      ? {
          habilidades: (
            <AbilitiesTab
              worldSlug={worldSlug}
              sheetId={sheet.id}
              sheetHref={sheetHref}
              module={abilitiesModule}
              context={context}
              data={abilities}
              abilities={abilityChanges.items}
              errors={abilityChanges.errors}
              costContext={{ fields, items: itemChanges.items }}
              use={canEdit ? abilityUse : null}
              catalog={catalogAbilities}
              noteAbilities={noteAbilities}
              images={entityImages}
              onStar={canEdit ? (id, starred) => abilityChanges.change(id, { starred }) : null}
            />
          ),
        }
      : {}),
    ...(minis && minisModule && minisShown
      ? {
          minifichas: (
            <MinisTab
              worldSlug={worldSlug}
              sheet={sheet}
              cards={miniChanges.items}
              templates={minis.templates}
              images={minis.images}
              models={minis.models}
              errors={miniChanges.errors}
              canEdit={canEdit}
              onStar={(id, starred) => miniChanges.change(id, { starred })}
              onRestore={(id) => run(() => restoreMini({ worldSlug, id }))}
            />
          ),
        }
      : {}),
    ...(journal ? { diario: journal } : {}),
    ...(notes
      ? {
          notas: (
            <div className="flex flex-col gap-3">
              <SectionHeading icon={<NotePencilIcon size={20} aria-hidden />}>
                {names.notas}
              </SectionHeading>
              {anchors && (
                <SheetPins
                  worldSlug={worldSlug}
                  sheetId={sheet.id}
                  pageId={sheet.pageId}
                  anchors={anchors}
                  mode={!canEdit ? "read" : sheet.viewer === "owner" ? "owner" : "gm"}
                  pins={arrangement.data.pins}
                  change={ownsArrangement ? arrangement.change : undefined}
                />
              )}
              <Fragment key={notesVersion}>{notes}</Fragment>
            </div>
          ),
        }
      : {}),
    ...customPanels,
  };
  const summaryShown = useSummaryShown(sheet.id, panels);

  return (
    <div data-page-id={sheet.pageId} className="flex flex-col gap-3.5">
      {/* Marca invisible: los tests esperan a que el aviso esté conectado antes de cambiar nada */}
      <span
        hidden
        data-live-sheet={live ? "on" : "off"}
        data-sheet-saving={
          Object.keys(pending).length > 0 ||
          itemChanges.saving ||
          abilityChanges.saving ||
          miniChanges.saving ||
          arrangement.saving ||
          fieldChanges.busy
            ? "yes"
            : "no"
        }
      />
      {!canEdit && isGm && <p className="text-wiki-warning text-sm">{es.sheets.viewAsReadOnly}</p>}
      {panel.kind === "gone" && (
        <p role="status" className="text-wiki-warning text-sm">
          {es.inventory.form.gone}{" "}
          <Link href={sheetHref} scroll={false} className="text-wiki-link hover:underline">
            {es.inventory.form.backToSheet}
          </Link>
        </p>
      )}
      {abilityPanel.kind === "gone" && (
        <p role="status" className="text-wiki-warning text-sm">
          {es.abilities.form.gone}{" "}
          <Link href={sheetHref} scroll={false} className="text-wiki-link hover:underline">
            {es.abilities.form.backToSheet}
          </Link>
        </p>
      )}
      {abilityUse.notice && (
        <p
          role={abilityUse.notice.ok ? "status" : "alert"}
          className={`text-sm ${abilityUse.notice.ok ? "text-wiki-muted" : "text-wiki-danger"}`}
        >
          {abilityUse.notice.text}
        </p>
      )}
      {abilityUse.confirm && (
        <UseConfirmDialog
          message={abilityUse.confirm.message}
          onConfirm={abilityUse.confirmUse}
          onCancel={abilityUse.cancelUse}
        />
      )}
      {header}
      {custom.error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {custom.error}
        </p>
      )}
      {generalError && (
        <p role="alert" className="text-wiki-danger text-sm">
          {generalError}
        </p>
      )}
      {arrangement.error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {arrangement.error}
        </p>
      )}
      {canEdit && fieldChanges.element}
      {arranging && canEdit && <FieldChangesButton sheetId={sheet.id} onUndo={fieldChanges.undo} />}
      {arranging && canEdit && (
        <HiddenList
          modules={view.hiddenModules}
          fields={view.hiddenFields}
          change={arrangement.change}
        />
      )}
      {minis && minisModule && <PinnedMinis worldSlug={worldSlug} cards={miniChanges.items} />}
      <SheetHud
        worldSlug={worldSlug}
        sheet={sheet}
        portrait={portrait}
        cover={cover}
        imagePicker={imagePicker}
        playthroughName={playthroughName}
        modules={view.modules}
        allModules={sheet.modules}
        fieldsOf={fieldsOf}
        equipped={itemChanges.items.filter((item) => item.equipped)}
        context={context}
        arranging={arranging}
        onArrange={setArranging}
        compactHead={!summaryShown || detail !== null}
        favorites={
          abilitiesModule && abilities ? (
            <FavoriteAbilities
              abilities={abilityChanges.items}
              canEdit={canEdit}
              pending={abilityUse.busy}
              onUse={abilityUse.use}
              onUndo={abilityUse.undo}
              lastUse={abilities.lastUse}
              hrefOf={(id) => `${sheetHref}?habilidad=${id}`}
              folded={tabsLayout.folded("side:favorites")}
              onToggle={() => tabsLayout.toggleFold("side:favorites")}
            />
          ) : null
        }
        main={
          <SheetTabs
            sheetId={sheet.id}
            customLabels={customLabels}
            onAddTab={
              canEdit && sheet.kind === "character"
                ? (name) => {
                    const id = crypto.randomUUID();
                    const blockId = crypto.randomUUID().slice(0, 8);
                    custom.change((tabs) => addTab(tabs, id, name, blockId));
                    void custom.createPage(id, blockId);
                    showSheetTab(sheet.id, customTabKey(id));
                  }
                : null
            }
            onAddMinis={
              canEdit && minis && minisModule && !minisShown
                ? () => {
                    tabsLayout.toggleCompact(MINIS_TAB_ON);
                    showSheetTab(sheet.id, "minifichas");
                  }
                : null
            }
            panels={panels}
            detail={detail}
          />
        }
      />
      {aiFile && <AiPanel file={aiFile} importHref={sheetImportPath(worldSlug, sheet.id)} />}
      {canEdit && arranging && effects && (
        <SheetRecipe
          worldSlug={worldSlug}
          sheetId={sheet.id}
          recipe={effects.recipe}
          own={effects.ownRecipe}
        />
      )}
      {openBreakdown && (
        <BreakdownDialog breakdown={openBreakdown} onClose={() => setOpenKey(null)} />
      )}
    </div>
  );
}
