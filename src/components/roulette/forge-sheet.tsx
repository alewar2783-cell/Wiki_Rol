import { CheckIcon } from "@/components/icons/check";
import { FlameIcon } from "@/components/icons/flame";
import { useState } from "react";
import {
  RANKS,
  SACRIFICE_MAX,
  SACRIFICE_MIN,
  sacrificeFloor,
  sacrificeTable,
  type Catalog,
  type OddsConfig,
  type SessionState,
} from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { RankBadge } from "./rank-badge";
import { Sheet } from "./sheet";
import { SkillRow } from "./skill-row";

const words = esRoulette;

type Props = {
  /** De quién son las habilidades; null, de nadie. */
  owner: string | null;
  catalog: Catalog;
  session: SessionState;
  odds: OddsConfig;
  onConfirm: (skillIds: string[]) => void;
  onClose: () => void;
};

/** Forja: elegir 2 o 3 habilidades en juego para devolverlas a la bolsa a cambio de una tirada asegurada. */
export function ForgeSheet({ owner, catalog, session, odds, onConfirm, onClose }: Props) {
  const [selected, setSelected] = useState<string[]>([]);

  const inPlay = catalog.filter((skill) => session.out[skill.id]?.reason === "drawn");
  const chosen = inPlay.filter((skill) => selected.includes(skill.id));
  const ready = chosen.length >= SACRIFICE_MIN && chosen.length <= SACRIFICE_MAX;
  const floor = ready ? sacrificeFloor(chosen) : null;
  const table = floor ? sacrificeTable(floor, chosen.length, odds) : {};
  const totalWeight = Object.values(table).reduce((sum, weight) => sum + weight, 0);

  const toggle = (id: string) => {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return current.length >= SACRIFICE_MAX ? current : [...current, id];
    });
  };

  return (
    <Sheet
      title={owner ? words.forge.titleOf(owner) : words.forge.title}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {floor ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold text-wiki-accent">
                {words.forge.guaranteed(floor)}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-wiki-muted">
                {RANKS.filter((rank) => table[rank]).map((rank) => (
                  <span key={rank} className="flex items-center gap-1 tabular-nums">
                    <RankBadge rank={rank} size="sm" />
                    {Math.round(((table[rank] ?? 0) / totalWeight) * 100)} %
                  </span>
                ))}
              </span>
            </div>
          ) : (
            <p className="text-sm text-wiki-muted">{words.forge.pick(chosen.length)}</p>
          )}
          <button
            type="button"
            disabled={!ready}
            onClick={() => onConfirm(selected)}
            className="btn btn-primary btn-lg"
          >
            <FlameIcon size={18} aria-hidden />
            {words.forge.confirm}
          </button>
        </div>
      }
    >
      <p className="pb-2 text-sm text-wiki-muted">{words.forge.intro}</p>
      {inPlay.length < SACRIFICE_MIN ? (
        <p className="py-2">{words.forge.empty}</p>
      ) : (
        <ul className="divide-y divide-wiki-border">
          {inPlay.map((skill) => {
            const isOn = selected.includes(skill.id);
            const isFull = !isOn && selected.length >= SACRIFICE_MAX;
            return (
              <SkillRow
                key={skill.id}
                skill={skill}
                dimmed={isFull}
                action={
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isOn}
                    aria-label={skill.name}
                    disabled={isFull}
                    onClick={() => toggle(skill.id)}
                    className={`flex size-11 shrink-0 items-center justify-center rounded-wiki border ${isOn ? "border-wiki-accent bg-wiki-accent text-wiki-bg" : "border-wiki-border"}`}
                  >
                    {isOn ? <CheckIcon size={18} aria-hidden /> : null}
                  </button>
                }
              />
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
