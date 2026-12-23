"use client";

import type { ReactNode } from "react";
import { PlusIcon } from "@/components/icons/plus";
import { esBestiary } from "@/i18n/bestiary";
import { byId } from "@/lib/bestiary/calc";
import {
  BEAST_STATS,
  type BeastStat,
  type Change,
  clampStat,
  MAX_POINTS,
  type Piece,
} from "@/lib/bestiary/types";
import { formatNumber, lowerFirst } from "@/lib/bestiary/words";
import { grouped } from "./builder-view";
import { NumberInput } from "./number-input";
import { iconOf, PieceIcon, toneStyle } from "./piece-icon";
import { PieceMenu } from "./piece-menu";
import { type PieceTab, useBestiary } from "./store";

const t = esBestiary;
const TABS = Object.keys(t.pieces.tabs) as PieceTab[];

const cellClass =
  "text-wiki-text hover:border-wiki-glass-line-strong rounded-wiki h-11 w-14 border border-transparent bg-transparent px-1.5 text-base focus:border-(--wiki-focus) md:h-8 md:text-[15px]";
export const tabClass =
  "text-wiki-muted hover:text-wiki-text aria-pressed:border-wiki-glass-line-strong aria-pressed:bg-wiki-selected aria-pressed:text-wiki-text inline-flex min-h-11 shrink-0 items-center rounded-full border border-transparent px-3.5 text-sm font-semibold whitespace-nowrap md:min-h-8";
export const tabRow =
  "-mx-4 flex items-center gap-1 overflow-x-auto px-4 pane-lg:mx-0 pane-lg:px-0";

/** Todas las piezas, por clase: los números se cambian ahí mismo y el nombre abre el formulario. */
export function PiecesView() {
  const { tab, go, createPiece, loadBase, busy } = useBestiary();
  return (
    <div className="flex flex-col gap-3">
      <div className="pane-lg:flex-row pane-lg:items-center flex flex-col gap-2">
        <div role="group" aria-label={t.pieces.classes} className={`${tabRow} min-w-0 flex-1`}>
          {TABS.map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={tab === one}
              onClick={() => go("pieces", one)}
              className={tabClass}
            >
              {t.pieces.tabs[one]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-sm self-start"
          onClick={() => createPiece(tab, {}, { use: false })}
        >
          <PlusIcon size={14} />
          {t.pieces.add[tab]}
        </button>
      </div>
      <p className="text-wiki-muted text-[13px]">
        {tab === "ability" || tab === "type" ? t.pieces.hintName : t.pieces.hintNumbers}
        {(tab === "gear" || tab === "material") && ` ${t.pieces.gearNote}`}
      </p>
      <Table tab={tab} />
      <button
        type="button"
        className="btn btn-quiet btn-sm self-start"
        disabled={busy}
        onClick={loadBase}
      >
        {t.start.add}
      </button>
    </div>
  );
}

function Table({ tab }: { tab: PieceTab }) {
  const { lib, changePiece } = useBestiary();
  const list = lib[tab] as Piece[];
  if (list.length === 0 && tab !== "type") {
    return <p className="text-wiki-muted">{t.pieces.empty}</p>;
  }
  switch (tab) {
    case "species":
      return <SpeciesTable />;
    case "modifier":
      return grouped(lib.group, lib.modifier, (one) => one.groupId).map(
        ({ group, list: mods }) =>
          mods.length > 0 && (
            <Section key={group?.id ?? "none"} title={group?.name ?? t.noGroup}>
              {mods.map((mod) => {
                const gives = byId(lib.ability, mod.abilityId);
                return (
                  <Line key={mod.id} piece={mod}>
                    <ChangeCells piece={mod} />
                    {gives && <Note>{t.pieces.gives(gives.name)}</Note>}
                    {mod.rule && <Note>{mod.rule}</Note>}
                  </Line>
                );
              })}
            </Section>
          ),
      );
    case "gear":
      return (
        <Section>
          {lib.gear.map((gear) => (
            <Line key={gear.id} piece={gear}>
              <ChangeCells piece={gear} />
            </Line>
          ))}
        </Section>
      );
    case "material":
      return (
        <Section>
          {lib.material.map((material) => (
            <Line key={material.id} piece={material}>
              <span className="inline-flex items-center">
                <Note>{t.pieces.goodPart} ×</Note>
                <NumberInput
                  label={t.pieces.factor(material.name)}
                  className={cellClass}
                  value={material.factor}
                  onSave={(value) =>
                    changePiece(material, { factor: Math.min(100, Math.max(0, value)) })
                  }
                />
              </span>
              {material.changes.length > 0 && <ChangeCells piece={material} />}
              {material.rule && <Note>{material.rule}</Note>}
            </Line>
          ))}
        </Section>
      );
    case "ability":
      return (
        <Section>
          {lib.ability.map((ability) => (
            <Line key={ability.id} piece={ability}>
              <Note>{ability.text}</Note>
              {ability.combat && (
                <span className="text-wiki-success text-[13px]">{t.pieces.inSimulator}</span>
              )}
            </Line>
          ))}
        </Section>
      );
    case "type":
      return (
        <>
          <Section title={t.pieces.types}>
            {lib.type.map((type) => (
              <Line key={type.id} piece={type}>
                <Note>{t.species(lib.species.filter((one) => one.typeId === type.id).length)}</Note>
              </Line>
            ))}
          </Section>
          <Section title={t.pieces.groups}>
            {lib.group.map((group) => (
              <Line key={group.id} piece={group}>
                <Note>{group.single ? t.pieces.one : t.pieces.many}</Note>
              </Line>
            ))}
          </Section>
        </>
      );
  }
}

const Note = ({ children }: { children: ReactNode }) => (
  <span className="text-wiki-muted text-[13px] leading-snug">{children}</span>
);

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="max-w-5xl">
      {title && <h2 className="text-wiki-soft pt-3 pb-1.5 text-sm font-bold">{title}</h2>}
      <ul className="border-wiki-line border-t">{children}</ul>
    </section>
  );
}

function PieceName({ piece }: { piece: Piece }) {
  const { editPiece } = useBestiary();
  return (
    <button
      type="button"
      onClick={() => editPiece(piece)}
      className="hover:text-wiki-link inline-flex min-h-11 max-w-full items-center gap-2 text-left font-semibold md:min-h-8"
    >
      <span
        className={piece.kind === "type" ? "text-(--tone)" : "text-wiki-muted"}
        style={piece.kind === "type" ? toneStyle(piece.tone) : undefined}
      >
        <PieceIcon name={iconOf(piece)} kind={piece.kind} size={16} />
      </span>
      <span className="min-w-0 break-words">{piece.name}</span>
      {piece.hidden && (
        <span className="text-wiki-muted border-wiki-glass-line rounded-full border px-2 text-xs font-normal">
          {t.pieces.hidden}
        </span>
      )}
    </button>
  );
}

function Line({ piece, children }: { piece: Piece; children: ReactNode }) {
  return (
    <li
      className={`border-wiki-line flex items-center gap-2 border-b py-0.5 ${piece.hidden ? "opacity-70" : ""}`}
    >
      <div className="pane-md:grid-cols-[13rem_minmax(0,1fr)] grid min-w-0 flex-1 grid-cols-1 items-center gap-x-3">
        <PieceName piece={piece} />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5">{children}</div>
      </div>
      <PieceMenu piece={piece} />
    </li>
  );
}

const PREFIX = { mul: "×", add: "+", set: "=" } as const;

function ChangeCells({ piece }: { piece: Piece<"modifier" | "gear" | "material"> }) {
  const { changePiece } = useBestiary();
  if (piece.changes.length === 0) return <Note>{t.pieces.noEffect}</Note>;
  return piece.changes.map((change: Change, index) => (
    <span key={index} className="inline-flex items-center text-sm">
      <Note>
        {lowerFirst(t.stats[change.stat])}
        {!(change.op === "add" && change.value < 0) && ` ${PREFIX[change.op]}`}
      </Note>
      <NumberInput
        label={t.pieces.cell(t.stats[change.stat], piece.name)}
        className={cellClass}
        value={change.value}
        onSave={(typed) => {
          const value = Math.min(MAX_POINTS, Math.max(-MAX_POINTS, typed));
          changePiece(piece as Piece<"modifier">, {
            changes: piece.changes.map((one, i) => (i === index ? { ...one, value } : one)),
          });
        }}
      />
    </span>
  ));
}

function SpeciesTable() {
  const { lib, changePiece } = useBestiary();
  const setStat = (species: Piece<"species">, stat: BeastStat, value: number) =>
    changePiece(species, { stats: { ...species.stats, [stat]: clampStat(stat, value) } });
  return (
    <table className="w-full max-w-5xl border-collapse text-[15px]">
      <thead className="text-wiki-muted pane-lg:table-header-group hidden text-[13px]">
        <tr>
          <th scope="col" className="py-1.5 text-left font-semibold">
            {t.pieces.add.species}
          </th>
          {BEAST_STATS.map((stat) => (
            <th
              key={stat}
              scope="col"
              title={t.stats[stat]}
              className="px-1.5 text-right font-semibold"
            >
              {t.statsShort[stat]}
            </th>
          ))}
          <td />
        </tr>
      </thead>
      {grouped(lib.type, lib.species, (one) => one.typeId).map(
        ({ group: type, list }) =>
          list.length > 0 && (
            <tbody key={type?.id ?? "none"}>
              <tr className="border-wiki-line border-b">
                <th
                  scope="rowgroup"
                  colSpan={BEAST_STATS.length + 2}
                  className="text-wiki-soft pt-4 pb-1.5 text-left text-sm font-bold"
                >
                  {type?.name ?? t.noType}
                </th>
              </tr>
              {list.map((one) => (
                <tr
                  key={one.id}
                  className={`border-wiki-line border-b ${one.hidden ? "opacity-70" : ""}`}
                >
                  <td className="py-0.5">
                    <PieceName piece={one} />
                    <small className="text-wiki-muted pane-lg:hidden block pb-1 text-[13px]">
                      {(["hp", "dmg", "v"] as const)
                        .map((stat) => `${t.stats[stat]} ${formatNumber(one.stats[stat])}`)
                        .join(" · ")}
                    </small>
                  </td>
                  {BEAST_STATS.map((stat) => (
                    <td key={stat} className="pane-lg:table-cell hidden text-right">
                      <NumberInput
                        label={t.pieces.cell(t.stats[stat], one.name)}
                        className={`${cellClass} text-right`}
                        value={one.stats[stat]}
                        onSave={(value) => setStat(one, stat, value)}
                      />
                    </td>
                  ))}
                  <td className="w-11">
                    <PieceMenu piece={one} />
                  </td>
                </tr>
              ))}
            </tbody>
          ),
      )}
    </table>
  );
}
