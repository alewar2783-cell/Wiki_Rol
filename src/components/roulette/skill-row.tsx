import type { ReactNode } from "react";
import type { Skill } from "@/lib/roulette";
import { RankBadge } from "./rank-badge";

type Props = {
  skill: Skill;
  /** Línea secundaria bajo el nombre. */
  note?: string;
  /** Si se pasa, el nombre es un botón que abre la tarjeta. */
  onOpen?: (skill: Skill) => void;
  /** Control a la derecha (botón, casilla…). */
  action?: ReactNode;
  dimmed?: boolean;
};

/** Fila de lista para una habilidad: sello de rango, nombre y una acción. */
export function SkillRow({ skill, note, onOpen, action, dimmed = false }: Props) {
  const label = (
    <>
      <span className="block truncate font-medium">{skill.name}</span>
      <span className="block truncate text-xs text-wiki-muted">{note ?? skill.actionType}</span>
    </>
  );
  return (
    <li className={`flex items-center gap-3 py-2 ${dimmed ? "opacity-55" : ""}`}>
      <RankBadge rank={skill.rank} />
      {onOpen ? (
        <button
          type="button"
          onClick={() => onOpen(skill)}
          className="min-h-11 min-w-0 flex-1 text-left md:min-h-0"
        >
          {label}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{label}</div>
      )}
      {action}
    </li>
  );
}

export const SMALL_BUTTON = "btn btn-sm shrink-0";
