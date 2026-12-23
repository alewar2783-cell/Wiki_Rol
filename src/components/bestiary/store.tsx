"use client";

import { useSearchParams } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useIsSidePanel, usePathname, useRouter } from "@/components/panels/panel-context";
import { esBestiary } from "@/i18n/bestiary";
import { autoName, byId, calculate } from "@/lib/bestiary/calc";
import { toCombatant } from "@/lib/bestiary/combatant";
import { type Draft, emptyDraft, parseDraft, remember } from "@/lib/bestiary/draft";
import { draftKey, readDraft, subscribeDraft, writeDraft } from "@/lib/bestiary/draft-storage";
import {
  dataOfForm,
  emptyForm,
  formOf,
  NEW,
  type PieceForm,
  speciesFormOf,
} from "@/lib/bestiary/form";
import { type GalleryFilters, NO_FILTERS } from "@/lib/bestiary/gallery";
import {
  addToGroup,
  isTouched,
  putAbility,
  putGear,
  putMod,
  putSpecies,
} from "@/lib/bestiary/recipe";
import type { ReadResult } from "@/lib/bestiary/read-text";
import { dataOf, toLibrary } from "@/lib/bestiary/schema";
import {
  type BeastGroup,
  type BeastStat,
  clampStat,
  emptyGroup,
  emptyRecipe,
  type GroupItem,
  MAX_RECIPE_NAME,
  type Piece,
  PIECE_KINDS,
  type PieceDataMap,
  type PieceKind,
  type Recipe,
  type Saved,
} from "@/lib/bestiary/types";
import { sameName, upperFirst } from "@/lib/bestiary/words";
import { sendHandoff } from "@/lib/combat/handoff";
import {
  loadBestiaryBase,
  placeBeasts,
  savePiece,
  saveRecipe,
  setBestiaryDeleted,
  setPieceFlags,
} from "@/server/actions/bestiary";
import { focusTarget } from "./ui";

// El estado del bestiario: las piezas (de la base), lo que está a medio armar (de este navegador) y qué se está viendo.
// Todo cambio se ve al instante; si la base lo rechaza, vuelve atrás con un aviso.

const t = esBestiary;

const VIEWS = { galeria: "gallery", armar: "build", guardadas: "saved", piezas: "pieces" } as const;
export type View = (typeof VIEWS)[keyof typeof VIEWS];
export type PieceTab = Exclude<PieceKind, "group">;
type Place = { view: View; tab: PieceTab };
const isView = (value: string | null): value is keyof typeof VIEWS =>
  value !== null && Object.hasOwn(VIEWS, value);
const isTab = (value: string | null): value is PieceTab =>
  value !== "group" && (PIECE_KINDS as readonly string[]).includes(value ?? "");

export type Notice = { id: number; text: string; action?: { label: string; run: () => void } };

export type EditorRequest = {
  key: number;
  /** null: es nueva. */
  id: string | null;
  /** Duplicar: va después de esta. */
  afterId?: string | undefined;
  title: string;
  form: PieceForm;
  /** Al crearla queda puesta en lo que se arma; con `gearId`, el material va en esa pieza. */
  use: boolean;
  gearId?: string | undefined;
  /** Los números ya vienen de una criatura armada: sin «Partir de». */
  fixed?: boolean;
  returnTo: HTMLElement | null;
};
export type Dialog =
  | { kind: "remove"; piece: Piece; returnTo: HTMLElement | null }
  | { kind: "simulate"; items: GroupItem[]; returnTo: HTMLElement | null }
  | { kind: "place"; items: GroupItem[]; returnTo: HTMLElement | null };

export type BestiaryProps = {
  worldId: string;
  worldSlug: string;
  userId: string;
  pieces: Piece[];
  saved: Saved;
  /** El mundo tiene elegido el sistema de combate del Simulador. */
  canSimulate: boolean;
  /** Dónde se pueden poner criaturas, y la partida elegida en la barra. */
  playthroughs: { id: string; label: string }[];
  currentPlaythroughId: string | null;
};

export function useBestiaryStore(props: BestiaryProps) {
  const { worldId, worldSlug, userId, canSimulate, playthroughs, currentPlaythroughId } = props;
  const router = useRouter();

  // --- Lo guardado -------------------------------------------------------
  const [pieces, setPieces] = useState(props.pieces);
  const [saved, setSaved] = useState(props.saved);
  const [seen, setSeen] = useState(props.pieces);
  const [pending, setPending] = useState(0);
  // Lo que manda el servidor gana, salvo que haya cambios en camino (no los tendría)
  if (seen !== props.pieces && pending === 0) {
    setSeen(props.pieces);
    setPieces(props.pieces);
    setSaved(props.saved);
  }
  const lib = useMemo(() => toLibrary(pieces), [pieces]);

  // --- Avisos ------------------------------------------------------------
  const [notice, setNotice] = useState<Notice | null>(null);
  const noticeId = useRef(0);
  const notify = useCallback((text: string, action?: Notice["action"]) => {
    setNotice({ id: ++noticeId.current, text, ...(action && { action }) });
  }, []);

  /** Llama a una acción del servidor. null si no se pudo (ya se avisó). */
  const run = async <R extends { ok: true } | { ok: false; error: string }>(
    action: () => Promise<R>,
    onError: (text: string) => void = notify,
  ): Promise<Extract<R, { ok: true }> | null> => {
    setPending((n) => n + 1);
    try {
      const result = await action();
      if (result.ok) return result as Extract<R, { ok: true }>;
      onError(result.error);
    } catch {
      onError(t.errors.generic);
    } finally {
      setPending((n) => n - 1);
    }
    return null;
  };
  const putPiece = (piece: Piece) =>
    setPieces((list) =>
      list.some((one) => one.id === piece.id)
        ? list.map((one) => (one.id === piece.id ? piece : one))
        : [...list, piece],
    );

  // --- A medio armar (este navegador) ------------------------------------
  const key = draftKey(worldId, userId);
  const raw = useSyncExternalStore(
    subscribeDraft,
    () => readDraft(key) ?? "",
    () => null, // en el servidor todavía no se sabe
  );
  const draft = useMemo(() => parseDraft(raw), [raw]);
  const setDraft = (change: (draft: Draft) => Partial<Draft>) => {
    // Se lee de nuevo: dos cambios seguidos no se pisan
    const current = parseDraft(readDraft(key));
    writeDraft(key, JSON.stringify({ ...current, ...change(current) }));
  };
  const setRecipe = (change: (recipe: Recipe) => Recipe) =>
    setDraft((current) => ({ recipe: change(current.recipe) }));
  /** Hace algo que tira lo armado, con «Deshacer». */
  const withUndo = (text: string, change: () => Partial<Draft>) => {
    const before = parseDraft(readDraft(key));
    setDraft(change);
    notify(text, { label: t.undo, run: () => setDraft(() => before) });
  };

  // --- Qué se ve ---------------------------------------------------------
  // En el panel principal, la dirección lo recuerda (así «Atrás» vuelve a la galería); en uno lateral, el componente
  const isSide = useIsSidePanel();
  const pathname = usePathname();
  const search = useSearchParams();
  const [sidePlace, setSidePlace] = useState<Place>({ view: "gallery", tab: "species" });
  const viewParam = search.get("v");
  const tabParam = search.get("c");
  const place: Place = isSide
    ? sidePlace
    : {
        view: isView(viewParam) ? VIEWS[viewParam] : "gallery",
        tab: isTab(tabParam) ? tabParam : "species",
      };
  const hrefOf = (view: View, tab?: PieceTab) => {
    const slug = Object.entries(VIEWS).find(([, one]) => one === view)![0];
    const query = view === "gallery" ? "" : `?v=${slug}${tab ? `&c=${tab}` : ""}`;
    return `/w/${worldSlug}/bestiario${query}`;
  };
  const go = (view: View, tab?: PieceTab) => {
    if (isSide) setSidePlace({ view, tab: tab ?? "species" });
    else if (view !== place.view || (tab && tab !== place.tab)) {
      window.history.pushState(null, "", hrefOf(view, tab).replace(/^[^?]*/, pathname));
    }
  };

  const [filters, setFilters] = useState<GalleryFilters>(NO_FILTERS);
  const [resultTab, setResultTab] = useState<"creature" | "group">("creature");
  /** En celular, el resultado desplegado desde abajo. */
  const [sheetOpen, setSheetOpen] = useState(false);

  // --- Armar -------------------------------------------------------------
  /** Algo cambió en la criatura por la búsqueda, una tarjeta o lo recién creado: se va al armador. */
  const showBuilder = () => {
    setDraft(({ recipe, usedAt }) =>
      recipe.species ? { usedAt: { ...usedAt, [recipe.species]: Date.now() } } : {},
    );
    setResultTab("creature");
    setSheetOpen(false);
    setFilters((current) => ({ ...current, text: "" }));
    go("build");
  };
  const buildRecipe = (recipe: Recipe, count = 1, comboId: string | null = null) => {
    setDraft(() => ({ recipe, count, comboId }));
    showBuilder();
  };
  /** Elegir una criatura: conserva los modificadores y el equipo que ya estaban puestos. */
  const pickSpecies = (id: string) => {
    setDraft(({ recipe, comboId }) =>
      recipe.species === id ? {} : { recipe: putSpecies(recipe, id), comboId: comboId && null },
    );
    showBuilder();
  };
  const applyPiece = (kind: PieceKind, id: string, from = lib) => {
    if (kind === "species") return pickSpecies(id);
    if (!byId(from.species, draft.recipe.species)) return notify(t.search.pickFirst);
    setRecipe((recipe) => {
      if (kind === "modifier") return putMod(from, recipe, id);
      if (kind === "ability") return putAbility(recipe, id);
      const material = from.material.find((one) => one.baseKey === "hierro") ?? from.material[0];
      return kind === "gear" && material ? putGear(recipe, id, material.id) : recipe;
    });
    showBuilder();
  };
  /** Sumar lo leído a lo que ya está armado. */
  const addRead = ({ recipe: read }: ReadResult) => {
    setRecipe((recipe) => {
      let next = recipe;
      for (const id of read.mods) next = putMod(lib, next, id);
      for (const [gear, material] of read.gear) next = putGear(next, gear, material);
      for (const id of read.abilities) next = putAbility(next, id);
      return next;
    });
    showBuilder();
  };
  const restart = () => {
    setSheetOpen(false);
    withUndo(t.builder.restarted, () => ({ recipe: emptyRecipe(), count: 1, comboId: null }));
  };
  const cleanRecipe = () =>
    withUndo(t.builder.cleaned, () => ({
      recipe: { ...draft.recipe, mods: [], gear: [], abilities: [], adjust: {}, name: "" },
    }));

  // --- El grupo ----------------------------------------------------------
  const setGroup = (change: (group: BeastGroup) => BeastGroup) =>
    setDraft((current) => ({ group: change(current.group) }));
  const addRecipeToGroup = (item: GroupItem) => {
    const items = addToGroup(draft.group.items, item);
    if (items.length > 20) {
      notify(t.result.groupFull);
      return false;
    }
    setDraft((current) => ({
      group: { ...current.group, items },
      recents: remember(current.recents, item.recipe),
    }));
    return true;
  };
  const addCurrentToGroup = () => {
    if (!addRecipeToGroup({ recipe: draft.recipe, count: draft.count })) return;
    setDraft(() => ({ count: 1 }));
    notify(t.result.added);
  };
  const emptyTheGroup = () => {
    setResultTab("creature");
    withUndo(t.result.groupEmptied, () => ({ group: emptyGroup(), groupId: null }));
  };

  // --- Guardar combinaciones y grupos ------------------------------------
  const nameOf = (recipe: Recipe) => recipe.name || autoName(lib, recipe) || t.saved.missingSpecies;
  const mergeSaved = (next: Saved) =>
    setSaved((current) => {
      const merge = <T extends { id: string }>(list: T[], fresh: T[]) => [
        ...fresh.filter((one) => !list.some((old) => old.id === one.id)),
        ...list.map((old) => fresh.find((one) => one.id === old.id) ?? old),
      ];
      return {
        combos: merge(current.combos, next.combos),
        groups: merge(current.groups, next.groups),
      };
    });
  const storeCombo = async (recipe: Recipe, id: string | null) => {
    const result = await run(() =>
      saveRecipe(worldSlug, {
        id,
        kind: "combo",
        name: recipe.name,
        data: { items: [{ recipe, count: 1 }], fights: "", loot: "" },
      }),
    );
    if (result) mergeSaved(result.saved);
    return result?.saved.combos[0] ?? null;
  };
  const saveCombo = async (asNew = false) => {
    const { recipe } = draft;
    const id = asNew ? null : (byId(saved.combos, draft.comboId)?.id ?? null);
    const text = JSON.stringify(recipe);
    if (!id && saved.combos.some((one) => JSON.stringify(one.recipe) === text)) {
      return notify(t.saved.already);
    }
    const combo = await storeCombo(recipe, id);
    if (!combo) return;
    setDraft((current) => ({ comboId: combo.id, recents: remember(current.recents, recipe) }));
    notify(id ? t.saved.changed : t.saved.done(nameOf(recipe)));
  };
  const storeGroup = async ({ name, items, fights, loot }: BeastGroup, id: string | null) => {
    const result = await run(() =>
      saveRecipe(worldSlug, { id, kind: "group", name, data: { items, fights, loot } }),
    );
    if (result) mergeSaved(result.saved);
    return result?.saved.groups[0] ?? null;
  };
  const describeItems = (items: readonly GroupItem[]) =>
    items.map((one) => `${one.count} × ${nameOf(one.recipe)}`).join(" + ");
  const saveGroup = async (asNew = false) => {
    const id = asNew ? null : (byId(saved.groups, draft.groupId)?.id ?? null);
    const base = draft.group.name || describeItems(draft.group.items).slice(0, 60).trim();
    const name = asNew ? t.result.copy(base).slice(0, MAX_RECIPE_NAME) : base;
    const group = await storeGroup({ ...draft.group, name }, id);
    if (!group) return;
    setDraft((current) => ({ groupId: group.id, group: { ...current.group, name } }));
    notify(id ? t.saved.changed : t.saved.done(name));
  };
  const openCombo = (id: string) => {
    const combo = byId(saved.combos, id);
    if (combo) buildRecipe(combo.recipe, 1, id);
  };
  const openGroup = (id: string) => {
    const found = byId(saved.groups, id);
    if (!found) return;
    const { name, items, fights, loot } = found;
    setDraft(() => ({ group: { name, items, fights, loot }, groupId: id }));
    setResultTab("group");
    setSheetOpen(true);
    go("build");
  };
  const addComboToGroup = (id: string) => {
    const combo = byId(saved.combos, id);
    if (!combo || !addRecipeToGroup({ recipe: combo.recipe, count: 1 })) return;
    setResultTab("group");
    setSheetOpen(true);
    go("build");
  };
  const duplicateSaved = async (kind: "combo" | "group", id: string) => {
    if (kind === "combo") {
      const combo = byId(saved.combos, id);
      if (!combo) return;
      const name = t.result.copy(nameOf(combo.recipe)).slice(0, MAX_RECIPE_NAME);
      if (await storeCombo({ ...combo.recipe, name }, null)) notify(t.saved.done(name));
      return;
    }
    const group = byId(saved.groups, id);
    if (!group) return;
    const name = t.result.copy(group.name).slice(0, MAX_RECIPE_NAME);
    if (await storeGroup({ ...group, name }, null)) notify(t.saved.done(name));
  };
  const removeSaved = async (id: string) => {
    const before = saved;
    const without = <T extends { id: string }>(list: T[]) => list.filter((one) => one.id !== id);
    setSaved({ combos: without(saved.combos), groups: without(saved.groups) });
    if (!(await run(() => setBestiaryDeleted(worldSlug, "recipe", id, true)))) {
      setSaved(before);
      return;
    }
    notify(t.saved.deleted, {
      label: t.undo,
      run: async () => {
        if (await run(() => setBestiaryDeleted(worldSlug, "recipe", id, false))) setSaved(before);
      },
    });
  };

  // --- Piezas ------------------------------------------------------------
  /** Cambia una pieza ya guardada (un número suelto): se ve ya mismo y vuelve atrás si no se pudo. */
  const changePiece = async <K extends PieceKind>(
    piece: Piece<K>,
    change: Partial<PieceDataMap[K]>,
  ) => {
    const next = { ...piece, ...change } as Piece<K>;
    putPiece(next as Piece);
    const result = await run(() =>
      savePiece(worldSlug, {
        id: piece.id,
        kind: piece.kind,
        name: piece.name,
        data: dataOf(next),
      }),
    );
    putPiece(result ? result.piece : (piece as Piece));
    return result !== null;
  };
  const changeBase = async (species: Piece<"species">, stat: BeastStat, value: number) => {
    const stats = { ...species.stats, [stat]: clampStat(stat, value) };
    return changePiece(species, { stats });
  };
  const flagPiece = async (piece: Piece, flags: { starred?: boolean; hidden?: boolean }) => {
    putPiece({ ...piece, ...flags });
    if (!(await run(() => setPieceFlags(worldSlug, piece.id, flags)))) putPiece(piece);
  };
  const removePiece = async (piece: Piece) => {
    if (!(await run(() => setBestiaryDeleted(worldSlug, "piece", piece.id, true)))) return;
    setPieces((list) => list.filter((one) => one.id !== piece.id));
    setEditor(null);
    notify(t.remove.done(piece.name), {
      label: t.undo,
      run: async () => {
        if (await run(() => setBestiaryDeleted(worldSlug, "piece", piece.id, false))) {
          putPiece(piece);
        }
      },
    });
  };
  const loadBase = async () => {
    const result = await run(() => loadBestiaryBase(worldSlug));
    if (!result) return;
    setPieces(result.pieces);
    notify(result.added > 0 ? t.start.loaded(result.added) : t.start.complete);
  };

  /** La pieza de esa clase con ese nombre; si no está, la crea. */
  const ensurePiece = async (kind: "type" | "group" | "ability", name: string, single = false) => {
    const found = (lib[kind] as Piece[]).find((one) => sameName(one.name, name));
    if (found) return found;
    const form = { ...emptyForm(kind, lib, draft.recipe), name, single };
    const data = dataOfForm(form, { typeId: null, groupId: null, abilityId: null });
    const result = await run(() =>
      savePiece(worldSlug, { id: null, kind, name: upperFirst(name.trim()), data }),
    );
    if (result) putPiece(result.piece);
    return result?.piece ?? null;
  };

  // --- El formulario -----------------------------------------------------
  const [editor, setEditor] = useState<EditorRequest | null>(null);
  const editorKey = useRef(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const openEditor = (request: Omit<EditorRequest, "key" | "returnTo">) => {
    setNotice(null);
    setEditor({ ...request, key: ++editorKey.current, returnTo: focusTarget() });
  };
  const createPiece = (
    kind: PieceKind,
    preset: Partial<PieceForm> = {},
    options: { use?: boolean; gearId?: string | undefined } = {},
  ) => {
    const building = place.view === "build";
    openEditor({
      id: null,
      title: t.editor.create(t.kinds[kind]),
      form: { ...emptyForm(kind, lib, draft.recipe), ...preset },
      use:
        options.use ??
        (building && (kind === "species" || byId(lib.species, draft.recipe.species) !== undefined)),
      gearId: options.gearId,
    });
  };
  const editPiece = (piece: Piece) =>
    openEditor({
      id: piece.id,
      title: t.editor.edit(piece.name),
      form: formOf(piece, lib, draft.recipe),
      use: false,
    });
  const duplicatePiece = (piece: Piece) => {
    const form = formOf(piece, lib, draft.recipe);
    const names = lib[piece.kind].map((one) => one.name);
    let name = t.result.copy(piece.name);
    for (let n = 2; names.some((one) => sameName(one, name)); n++) {
      name = `${piece.name} (copia ${n})`;
    }
    openEditor({
      id: null,
      afterId: piece.id,
      title: t.editor.create(t.kinds[piece.kind]),
      form: { ...form, name: name.slice(0, 60), aliases: "" },
      use: false,
      fixed: true,
    });
  };
  const convertToSpecies = (recipe: Recipe) => {
    const form = speciesFormOf(lib, recipe);
    if (!form) return notify(t.search.pickFirst);
    setSheetOpen(false);
    openEditor({
      id: null,
      title: t.editor.create(t.kinds.species),
      form,
      use: false,
      fixed: true,
    });
  };
  /** Guarda el formulario. Devuelve el problema para mostrar ahí mismo, o null si quedó guardado. */
  const submitEditor = async (request: EditorRequest, form: PieceForm): Promise<string | null> => {
    const name = form.name.trim();
    if (!name) return t.editor.noName;
    if (
      (lib[form.kind] as Piece[]).some((one) => one.id !== request.id && sameName(one.name, name))
    ) {
      return t.editor.taken;
    }
    const wants = {
      type: form.kind === "species" && form.typeId === NEW ? form.newType.trim() : null,
      group: form.kind === "modifier" && form.groupId === NEW ? form.newGroup.trim() : null,
      ability: form.kind === "modifier" && form.abilityId === NEW ? form.newAbility.trim() : null,
    };
    if (Object.values(wants).includes("")) return t.editor.newName;
    // Los números se comprueban antes de crear nada
    const refs = {
      typeId: wants.type === null ? form.typeId || null : null,
      groupId: wants.group === null ? form.groupId || null : null,
      abilityId: wants.ability === null ? form.abilityId || null : null,
    };
    if (!dataOfForm(form, refs)) return t.errors.invalid;
    if (wants.type) refs.typeId = (await ensurePiece("type", wants.type))?.id ?? null;
    if (wants.group) {
      refs.groupId = (await ensurePiece("group", wants.group, form.newGroupSingle))?.id ?? null;
    }
    if (wants.ability) refs.abilityId = (await ensurePiece("ability", wants.ability))?.id ?? null;
    if (
      (wants.type && !refs.typeId) ||
      (wants.group && !refs.groupId) ||
      (wants.ability && !refs.abilityId)
    ) {
      return t.errors.generic;
    }

    let problem: string = t.errors.generic;
    const result = await run(
      () =>
        savePiece(worldSlug, {
          id: request.id,
          kind: form.kind,
          name,
          data: dataOfForm(form, refs),
          ...(request.afterId && { afterId: request.afterId }),
        }),
      // El aviso quedaría detrás de la ventana: se muestra adentro
      (text) => (problem = text),
    );
    if (!result) return problem;
    const { piece } = result;
    putPiece(piece);
    setEditor(null);
    if (request.id) {
      notify(t.editor.saved);
      return null;
    }
    const { kind, id } = piece;
    // (la biblioteca de este dibujo todavía no la tiene)
    const fresh = toLibrary([...pieces, piece]);
    const hasSpecies = byId(lib.species, draft.recipe.species) !== undefined;
    if (request.use && kind === "species") {
      pickSpecies(id);
      notify(t.editor.createdAndUsed(name));
    } else if (request.use && hasSpecies && ["modifier", "ability", "gear"].includes(kind)) {
      applyPiece(kind, id, fresh);
      notify(t.editor.createdAndUsed(name));
    } else if (request.use && hasSpecies && kind === "material" && request.gearId) {
      const { gearId } = request;
      setRecipe((recipe) => putGear(recipe, gearId, id));
      showBuilder();
      notify(t.editor.createdAndUsed(name));
    } else if (kind === "group") notify(t.editor.groupCreated(name));
    else if (kind === "species") {
      notify(t.editor.created(name), { label: t.editor.buildWithIt, run: () => pickSpecies(id) });
    } else notify(t.editor.created(name));
    return null;
  };
  const closeEditor = (request: EditorRequest, form: PieceForm, changed: boolean) => {
    setEditor(null);
    if (!changed) return;
    notify(t.editor.notSaved, {
      label: t.editor.recover,
      run: () => setEditor({ ...request, form, key: ++editorKey.current }),
    });
  };

  // --- Al Simulador ------------------------------------------------------
  const simulate = (items: readonly GroupItem[], replace: boolean) => {
    const entries = items.flatMap(({ recipe, count }) => {
      const beast = calculate(lib, recipe);
      return beast ? [{ template: toCombatant(beast), count }] : [];
    });
    if (entries.length === 0) return;
    if (!sendHandoff(worldId, { replace, sideName: t.simulate.sideName, entries })) {
      return notify(t.simulate.failed);
    }
    setDialog(null);
    setSheetOpen(false);
    setDraft((current) => ({
      recents: items.reduceRight((list, one) => remember(list, one.recipe), current.recents),
    }));
    router.push(`/w/${worldSlug}/simulador`);
  };

  /** Deja las criaturas en una partida, como mini-fichas del GM. */
  const placeInPlaythrough = async (
    items: GroupItem[],
    playthrough: { id: string; label: string },
  ) => {
    const result = await run(() =>
      placeBeasts(worldSlug, { playthroughId: playthrough.id, items }),
    );
    if (!result) return;
    setDialog(null);
    // «Fichas» muestra la partida elegida en la barra, o todas si no hay ninguna
    const see = { label: t.place.see, run: () => router.push(`/w/${worldSlug}/fichas`) };
    notify(
      t.place.done(result.placed, playthrough.label),
      [null, playthrough.id].includes(currentPlaythroughId) ? see : undefined,
    );
  };

  const species = byId(lib.species, draft.recipe.species);
  const canBuild = species !== undefined || draft.group.items.length > 0;
  return {
    worldId,
    worldSlug,
    canSimulate,
    playthroughs,
    currentPlaythroughId,
    lib,
    saved,
    busy: pending > 0,
    draft: draft ?? emptyDraft(),
    /** Ya se leyó lo que había a medio armar en este navegador. */
    ready: raw !== null,
    setDraft,
    setRecipe,
    // Sin nada para armar no hay armador: se ve la galería
    view: place.view === "build" && raw !== null && !canBuild ? ("gallery" as const) : place.view,
    tab: place.tab,
    go,
    filters,
    setFilters,
    resultTab:
      draft.group.items.length === 0
        ? ("creature" as const)
        : species
          ? resultTab
          : ("group" as const),
    setResultTab,
    sheetOpen,
    setSheetOpen,
    species,
    beast: useMemo(() => calculate(lib, draft.recipe), [lib, draft.recipe]),
    unfinished: species !== undefined && isTouched(draft.recipe),
    showBuilder,
    buildRecipe,
    pickSpecies,
    applyPiece,
    addRead,
    restart,
    cleanRecipe,
    setGroup,
    addCurrentToGroup,
    emptyTheGroup,
    nameOf,
    describeItems,
    saveCombo,
    saveGroup,
    openCombo,
    openGroup,
    addComboToGroup,
    duplicateSaved,
    removeSaved,
    changePiece,
    changeBase,
    flagPiece,
    removePiece,
    loadBase,
    ensurePiece,
    editor,
    createPiece,
    editPiece,
    duplicatePiece,
    convertToSpecies,
    submitEditor,
    closeEditor,
    dialog,
    askRemove: (piece: Piece) => setDialog({ kind: "remove", piece, returnTo: focusTarget() }),
    askSimulate: (items: GroupItem[]) =>
      setDialog({ kind: "simulate", items, returnTo: focusTarget() }),
    askPlace: (items: GroupItem[]) => setDialog({ kind: "place", items, returnTo: focusTarget() }),
    placeInPlaythrough,
    closeDialog: () => setDialog(null),
    simulate,
    notice,
    notify,
    dismissNotice: () => setNotice(null),
  };
}
export type BestiaryStore = ReturnType<typeof useBestiaryStore>;

const StoreContext = createContext<BestiaryStore | null>(null);
export const BestiaryProvider = StoreContext.Provider;
export function useBestiary(): BestiaryStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("Falta BestiaryProvider");
  return store;
}
