"use client";

import { EyeIcon } from "@/components/icons/eye";
import { LockSimpleIcon } from "@/components/icons/lock-simple";
import { es } from "@/i18n/es";
import {
  type AudienceGroups,
  type AudienceOption,
  describeVisibility,
  type VisibilityValue,
} from "@/lib/visibility";

type Props = {
  value: VisibilityValue;
  groups: AudienceGroups;
  /** Qué significa "heredar" aquí: "Como la página", "Como su contenedor"… */
  inheritLabel: string;
  onChange: (value: VisibilityValue) => void;
};

// "¿Quién puede ver esto?" para un bloque o una fila de la Infobox (PERM-04, PERM-05).
// Cada cambio se aplica al momento.
export function VisibilityPicker({ value, groups, inheritLabel, onChange }: Props) {
  const toggle = (id: string, on: boolean) => {
    const set = new Set(value.visibleTo);
    if (on) set.add(id);
    else set.delete(id);
    onChange({ visibility: "custom", visibleTo: [...set] });
  };

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-wiki-muted text-xs tracking-wide uppercase">{es.visibility.title}</p>
      {(
        [
          ["all", inheritLabel],
          ["gm", es.visibility.hidden],
          ["custom", es.visibility.reveal],
        ] as const
      ).map(([option, label]) => (
        <label key={option} className="flex items-center gap-2">
          <input
            type="radio"
            checked={value.visibility === option}
            onChange={() =>
              onChange({
                visibility: option,
                visibleTo: option === "custom" ? value.visibleTo : [],
              })
            }
          />
          {label}
        </label>
      ))}
      {value.visibility === "custom" && (
        <div className="flex max-h-56 flex-col gap-2 overflow-y-auto pl-5">
          <Group
            title={es.visibility.playthroughs}
            items={groups.playthroughs}
            value={value}
            toggle={toggle}
          />
          <Group
            title={es.visibility.participations}
            items={groups.participations}
            value={value}
            toggle={toggle}
          />
          <Group
            title={es.visibility.characters}
            items={groups.characters}
            value={value}
            toggle={toggle}
          />
          <Group
            title={es.visibility.campaigns}
            items={groups.campaigns}
            value={value}
            toggle={toggle}
          />
        </div>
      )}
    </div>
  );
}

function Group({
  title,
  items,
  value,
  toggle,
}: {
  title: string;
  items: AudienceOption[];
  value: VisibilityValue;
  toggle: (id: string, on: boolean) => void;
}) {
  if (items.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-0.5">
      <legend className="text-wiki-muted text-xs">{title}</legend>
      {items.map((item) => (
        <label key={item.id} className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={value.visibleTo.includes(item.id)}
            onChange={(event) => toggle(item.id, event.target.checked)}
          />
          {item.label}
        </label>
      ))}
    </fieldset>
  );
}

/** Indicador del GM (PERM-07): candado si está oculto, ojo si está revelado a algunos. */
export function VisibilityBadge({
  value,
  groups,
  inheritLabel,
}: {
  value: VisibilityValue | null;
  groups: AudienceGroups;
  inheritLabel: string;
}) {
  if (!value || value.visibility === "all") return null;
  const text = describeVisibility(value, groups, {
    hidden: es.visibility.hidden,
    inherited: inheritLabel,
    revealedTo: es.visibility.revealedTo,
    nobody: es.visibility.nobody,
  });
  const Icon = value.visibility === "gm" ? LockSimpleIcon : EyeIcon;
  return (
    <span
      role="img"
      title={text}
      aria-label={text}
      className={`shrink-0 ${value.visibility === "gm" ? "text-[var(--vis-gm)]" : "text-[var(--vis-custom)]"}`}
    >
      <Icon size={12} />
    </span>
  );
}
