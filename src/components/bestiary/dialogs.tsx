"use client";

import { useState } from "react";
import { esBestiary } from "@/i18n/bestiary";
import { MAX_COMBATANTS } from "@/engines/combat/rolleandou/fight";
import { copiesOf, ignoredInFight } from "@/lib/bestiary/combatant";
import { usesOf } from "@/lib/bestiary/recipe";
import { placedBeasts } from "@/lib/bestiary/placement";
import type { GroupItem, Piece } from "@/lib/bestiary/types";
import { MAX_MINIS_PER_PLAYTHROUGH } from "@/lib/sheets/minis";
import { useBestiary } from "./store";
import { Field, Modal, Segmented, selectClass } from "./ui";

const t = esBestiary;
const MAX_SHOWN = 6;

/** Antes de borrar una pieza: dónde se usa y qué pasa con eso. */
export function RemoveDialog({ piece, returnTo }: { piece: Piece; returnTo: HTMLElement | null }) {
  const { lib, saved, removePiece, closeDialog, busy } = useBestiary();
  const uses = usesOf(lib, saved, piece.kind, piece.id, t.saved.missingSpecies);
  const { then } = t.remove;
  const { kind } = piece;
  const after = kind === "species" || kind === "type" || kind === "group" ? then[kind] : then.other;
  const confirm = async () => {
    await removePiece(piece);
    closeDialog();
  };
  return (
    <Modal
      title={t.remove.title(piece.name)}
      returnTo={returnTo}
      onClose={closeDialog}
      onSubmit={confirm}
      footer={
        <>
          <button type="button" data-autofocus className="btn" onClick={closeDialog}>
            {t.cancel}
          </button>
          <button type="submit" className="btn btn-danger" disabled={busy}>
            {t.remove.confirm}
          </button>
        </>
      }
    >
      {uses.length === 0 ? (
        <p>{t.remove.unused}</p>
      ) : (
        <>
          <p>{t.remove.usedIn(uses.length)}</p>
          <ul className="list-disc pl-5 text-sm">
            {uses.slice(0, MAX_SHOWN).map((use, index) => (
              <li key={index}>
                {use.name} <span className="text-wiki-muted">({t.remove.where[use.where]})</span>
              </li>
            ))}
            {uses.length > MAX_SHOWN && <li>{t.remove.andMore(uses.length - MAX_SHOWN)}</li>}
          </ul>
          <p className="text-wiki-soft">{after}</p>
        </>
      )}
    </Modal>
  );
}

/** «Probar en el Simulador»: qué entra y si reemplaza a la pelea que ya esté armada. */
export function SimulateDialog({
  items,
  returnTo,
}: {
  items: GroupItem[];
  returnTo: HTMLElement | null;
}) {
  const { lib, simulate, closeDialog } = useBestiary();
  const [mode, setMode] = useState<"add" | "replace">("add");
  const copies = copiesOf(lib, items);
  const textOnly = ignoredInFight(lib, items);
  return (
    <Modal
      title={t.simulate.title}
      returnTo={returnTo}
      onClose={closeDialog}
      onSubmit={() => simulate(items, mode === "replace")}
      footer={
        <>
          <button type="button" className="btn" onClick={closeDialog}>
            {t.cancel}
          </button>
          <button type="submit" data-autofocus className="btn btn-primary">
            {t.simulate.go}
          </button>
        </>
      }
    >
      <ul className="border-wiki-line max-h-60 overflow-y-auto border-t text-sm">
        {copies.map((copy, index) => (
          <li key={index} className="border-wiki-line flex justify-between gap-3 border-b py-1.5">
            <span>{copy.name}</span>
            <span className="text-wiki-muted shrink-0">{t.simulate.hp(copy.hp)}</span>
          </li>
        ))}
      </ul>
      <Field group label={t.simulate.mode}>
        <Segmented
          label={t.simulate.mode}
          value={mode}
          onChange={setMode}
          options={[
            ["add", t.simulate.add],
            ["replace", t.simulate.replace],
          ]}
        />
      </Field>
      <p className="text-wiki-muted text-sm">{t.simulate.side}</p>
      {textOnly.length > 0 && (
        <p className="text-wiki-warning text-sm">{t.simulate.textOnly(textOnly.join(", "))}</p>
      )}
      {copies.length > MAX_COMBATANTS && (
        <p className="text-wiki-warning text-sm">{t.simulate.tooMany(MAX_COMBATANTS)}</p>
      )}
    </Modal>
  );
}

/** Antes de poner criaturas en la partida: cuáles entran y con qué nombre. */
export function PlaceDialog({
  items,
  returnTo,
}: {
  items: GroupItem[];
  returnTo: HTMLElement | null;
}) {
  const { lib, playthroughs, currentPlaythroughId, placeInPlaythrough, closeDialog, busy } =
    useBestiary();
  // Con una sola partida no hay nada que elegir; con varias y ninguna elegida en la barra, la elige el GM
  const [chosen, setChosen] = useState(
    currentPlaythroughId ?? (playthroughs.length === 1 ? playthroughs[0]!.id : ""),
  );
  const playthrough = playthroughs.find((one) => one.id === chosen);
  const beasts = placedBeasts(lib, items);
  const tooMany = beasts.length > MAX_MINIS_PER_PLAYTHROUGH;
  return (
    <Modal
      title={t.place.go}
      returnTo={returnTo}
      onClose={closeDialog}
      onSubmit={() => playthrough && placeInPlaythrough(items, playthrough)}
      footer={
        <>
          <button type="button" className="btn" onClick={closeDialog}>
            {t.cancel}
          </button>
          <button
            type="submit"
            data-autofocus
            disabled={busy || !playthrough || tooMany || beasts.length === 0}
            className="btn btn-primary"
          >
            {t.place.go}
          </button>
        </>
      }
    >
      <Field label={t.place.where}>
        <select
          className={selectClass}
          value={chosen}
          onChange={(event) => setChosen(event.target.value)}
        >
          {!playthrough && <option value="">{t.place.choose}</option>}
          {playthroughs.map(({ id, label }) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <ul className="border-wiki-line max-h-60 overflow-y-auto border-t text-sm">
        {beasts.map((beast, index) => (
          <li key={index} className="border-wiki-line flex justify-between gap-3 border-b py-1.5">
            <span>{beast.name}</span>
            <span className="text-wiki-muted shrink-0">{t.simulate.hp(beast.hp)}</span>
          </li>
        ))}
      </ul>
      <p className="text-wiki-muted text-sm">{t.place.hint}</p>
      <p className="text-wiki-muted text-sm">{t.place.fixed}</p>
      {tooMany && (
        <p className="text-wiki-warning text-sm">{t.place.tooMany(MAX_MINIS_PER_PLAYTHROUGH)}</p>
      )}
    </Modal>
  );
}
