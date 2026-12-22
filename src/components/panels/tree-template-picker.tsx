"use client";

import { CrownIcon } from "@/components/icons/crown";
import { FlagIcon } from "@/components/icons/flag";
import { HouseLineIcon } from "@/components/icons/house-line";
import type { IconComponent } from "@/components/icons/icon";
import { PlusIcon } from "@/components/icons/plus";
import { SwordIcon } from "@/components/icons/sword";
import { TreeStructureIcon } from "@/components/icons/tree-structure";
import { es } from "@/i18n/es";
import { templateToSurface } from "@/lib/boards/surface";
import type { BoardTemplate } from "@/lib/boards/types";
import { type RelationId, relationsOf } from "@/lib/surface/templates";

const text = es.panels.create;

const ORDER: { id: BoardTemplate; icon: IconComponent }[] = [
  { id: "family", icon: HouseLineIcon },
  { id: "organization", icon: FlagIcon },
  { id: "military", icon: SwordIcon },
  { id: "court", icon: CrownIcon },
  { id: "blank", icon: PlusIcon },
];

/** Los vínculos que de verdad ofrece esa plantilla al dibujar. */
const relationNames = (id: BoardTemplate) =>
  relationsOf(templateToSurface(id)).map((relation) => es.surface.relations[relation.id]);

export function TreeTemplatePicker({
  value,
  onChange,
}: {
  value: BoardTemplate;
  onChange: (template: BoardTemplate) => void;
}) {
  return (
    <div role="group" aria-label={text.treeHint} className="flex flex-col gap-1">
      {ORDER.map(({ id, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className="hover:bg-wiki-hover aria-pressed:bg-wiki-selected rounded-wiki group flex min-h-12 items-center gap-3 px-2 py-1.5 text-left"
        >
          <span className="border-wiki-line text-wiki-muted group-aria-pressed:border-wiki-accent group-aria-pressed:text-wiki-accent rounded-wiki grid size-8 shrink-0 place-items-center border">
            <Icon size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{text.trees[id].name}</span>
            <span className="text-wiki-muted block truncate text-[12.5px]">
              {relationNames(id).slice(0, 4).join(" · ")}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

// Dos arriba, dos en el medio y una abajo: el mismo dibujo para todas, cambian los nombres y los vínculos
const SPOTS = [
  [85, 35],
  [215, 35],
  [85, 108],
  [215, 108],
  [85, 181],
] as const;
const LINKS: Record<Exclude<BoardTemplate, "blank">, [number, number, RelationId][]> = {
  family: [
    [0, 1, "pareja"],
    [0, 2, "hijo"],
    [2, 3, "hermano"],
    [2, 4, "hijo"],
  ],
  organization: [
    [0, 1, "socio"],
    [0, 2, "empleado"],
    [0, 3, "aprendiz"],
    [2, 4, "empleado"],
  ],
  military: [
    [0, 1, "escolta"],
    [0, 2, "alMando"],
    [0, 3, "recluta"],
    [2, 4, "alMando"],
  ],
  court: [
    [0, 1, "consorte"],
    [0, 2, "heredero"],
    [0, 3, "vasallo"],
    [3, 4, "vasallo"],
  ],
};

export function TreePreview({ template }: { template: BoardTemplate }) {
  const box =
    "bg-wiki-bg border-wiki-line rounded-wiki grid min-h-64 place-items-center border p-3 max-md:hidden";
  if (template === "blank") {
    return (
      <div className={box}>
        <p className="text-wiki-muted flex max-w-52 flex-col items-center gap-3 text-center text-sm">
          <TreeStructureIcon size={32} />
          {text.treeBlankPreview}
        </p>
      </div>
    );
  }
  const { name, people } = text.trees[template];
  return (
    <div className={box}>
      <svg viewBox="0 0 300 216" role="img" aria-label={text.treePreview(name)} className="w-full">
        {LINKS[template].map(([from, to, relation]) => {
          const [ax, ay] = SPOTS[from]!;
          const [bx, by] = SPOTS[to]!;
          const middle = (ay + by) / 2;
          return (
            <g key={`${from}-${to}`}>
              <path
                d={`M${ax} ${ay}V${middle}H${bx}V${by}`}
                className="stroke-wiki-muted fill-none"
              />
              <rect
                x={(ax + bx) / 2 - 27}
                y={middle - 8}
                width={54}
                height={16}
                rx={8}
                className="fill-wiki-canvas stroke-wiki-muted"
              />
              <text
                x={(ax + bx) / 2}
                y={middle + 3}
                textAnchor="middle"
                className="fill-wiki-text text-[8.5px]"
              >
                {es.surface.relations[relation]}
              </text>
            </g>
          );
        })}
        {people.map((person, index) => {
          const [x, y] = SPOTS[index]!;
          return (
            <g key={person}>
              <rect
                x={x - 34}
                y={y - 15}
                width={68}
                height={30}
                rx={6}
                className="fill-wiki-canvas stroke-wiki-accent"
              />
              <text
                x={x}
                y={y + 4}
                textAnchor="middle"
                className="fill-wiki-text text-[11px] font-semibold"
              >
                {person}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
