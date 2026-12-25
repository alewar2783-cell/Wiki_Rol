"use client";

import { CaretDownIcon } from "@/components/icons/caret-down";
import { SparkleIcon } from "@/components/icons/sparkle";
import { LinkedText } from "@/components/links/linked-text";
import Link from "next/link";
import { useState } from "react";
import { es } from "@/i18n/es";
import { withoutLinkMarks } from "@/lib/links/text-links";
import {
  abilityFoldKey,
  type AbilityNode,
  type AbilitySummary,
  abilityTree,
  type CostContext,
  costSummary,
  findAbilityNode,
  orderAbilityTree,
  type SheetAbility,
} from "@/lib/sheets/abilities";
import { type Arrangement, NO_CATEGORY } from "@/lib/sheets/arrangement";
import { natureOf } from "@/lib/sheets/ability-nature";
import type { ImageInfo } from "@/server/queries/assets";
import { FoldSection } from "../fold-section";
import { sheetTile } from "../look";
import { NatureTag } from "../panel-parts";
import { SortHandle, SortItem, SortList } from "../sortable";
import { useSheetLayout } from "../use-sheet-layout";
import { StarToggle } from "./favorite-abilities";
import type { AbilityUse } from "./use-ability";
import { UseButton } from "./use-button";

// El listado de habilidades agrupado por categorías (y subcategorías): tarjetas grandes que se comprimen a
// una línea, o filas que se abren. Lo usan la pestaña Habilidades y las pestañas propias.

export type AbilityGroupsProps = {
  sheetId: string;
  sheetHref: string;
  abilities: (AbilitySummary | SheetAbility)[];
  /** Ya unidas: abilityCategories(...). */
  categories: string[];
  /** Un camino («Invocaciones / Permanentes»): muestra solo lo de adentro, sin repetir su título. */
  root?: string | null;
  query?: string;
  list?: boolean;
  costContext: CostContext;
  use: AbilityUse | null;
  onStar: ((id: string, starred: boolean) => void) | null;
  images: Record<string, ImageInfo>;
  /** El orden que eligió el jugador; sin él, el de siempre. */
  order?: Pick<Arrangement, "categoryOrder" | "abilityOrder">;
  /** Guarda el orden nuevo de un nivel de grupos o de las habilidades de uno; nulo si ahora no se acomoda. */
  onOrder?: ((key: "categoryOrder" | "abilityOrder", ids: string[]) => void) | null;
};

type Node = AbilityNode<AbilitySummary | SheetAbility>;

const NO_ORDER = { categoryOrder: [], abilityOrder: [] };
const nodeId = (node: Node) => node.path ?? NO_CATEGORY;

// El orden guardado llega también al jugador: lo que el GM le oculta no se anota ahí, ni por su nombre ni por su id
const isShown = (ability: AbilitySummary | SheetAbility) =>
  !("isHidden" in ability && ability.isHidden);
const hasShown = (node: Node): boolean =>
  node.abilities.some(isShown) || node.children.some(hasShown);

/** Los grupos de un mismo nivel, que se ordenan entre sí. */
function Groups({
  nodes,
  sub,
  className,
  ...props
}: AbilityGroupsProps & { nodes: Node[]; sub: boolean; className: string }) {
  const { onOrder } = props;
  return (
    <SortList
      kind="category"
      ids={nodes.filter(hasShown).map(nodeId)}
      onOrder={onOrder && ((ids) => onOrder("categoryOrder", ids))}
      className={className}
    >
      {nodes.map((node) => (
        <SortItem key={nodeId(node)} id={nodeId(node)}>
          <Group {...props} node={node} sub={sub} />
        </SortItem>
      ))}
    </SortList>
  );
}

export function AbilityGroups(props: AbilityGroupsProps): React.ReactNode {
  const { abilities, categories, root = null, query = "", order = NO_ORDER } = props;
  const tree = orderAbilityTree(abilityTree(abilities, categories, query), order);
  if (root) {
    const node = findAbilityNode(tree, root);
    if (!node) {
      return (
        <p className="text-wiki-muted text-sm">
          {query.trim() ? es.abilities.noResults : es.abilities.empty}
        </p>
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <Cards {...props} abilities={node.abilities} />
        {node.children.length > 0 && (
          <Groups {...props} nodes={node.children} sub={false} className="flex flex-col gap-4" />
        )}
      </div>
    );
  }
  if (tree.length === 0) return null;
  return <Groups {...props} nodes={tree} sub={false} className="flex flex-col gap-4" />;
}

function Group({ node, sub, ...props }: AbilityGroupsProps & { node: Node; sub: boolean }) {
  return (
    <FoldSection
      small
      sub={sub}
      sheetId={props.sheetId}
      foldKey={`abilities:${nodeId(node)}`}
      title={node.label ?? es.abilities.noCategory}
      icon={sub ? undefined : <SparkleIcon size={20} aria-hidden />}
      count={node.count}
      actions={
        <SortHandle
          kind="category"
          id={nodeId(node)}
          label={node.label ?? es.abilities.noCategory}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <Cards {...props} abilities={node.abilities} />
        {node.children.length > 0 && (
          <Groups
            {...props}
            nodes={node.children}
            sub
            className="border-wiki-line ml-1.5 flex flex-col gap-3 border-l-2 pl-3"
          />
        )}
      </div>
    </FoldSection>
  );
}

function Cards({
  sheetId,
  sheetHref,
  abilities,
  list = false,
  costContext,
  use,
  onStar,
  images,
  onOrder,
}: AbilityGroupsProps) {
  const layout = useSheetLayout(sheetId);
  if (abilities.length === 0) return null;
  return (
    <SortList
      as="ul"
      kind="ability"
      ids={abilities.filter(isShown).map((ability) => ability.id)}
      onOrder={onOrder && ((ids) => onOrder("abilityOrder", ids))}
      className={list ? "flex flex-col" : "grid items-start gap-3 pane-lg:grid-cols-2"}
    >
      {abilities.map((ability) => {
        const key = abilityFoldKey(ability.id, list);
        return (
          <AbilityCard
            key={ability.id}
            ability={ability}
            href={`${sheetHref}/habilidad/${ability.id}`}
            costContext={costContext}
            use={use}
            onStar={onStar}
            list={list}
            image={images[ability.id] ?? null}
            // En lista arrancan cerradas y en tarjetas abiertas; lo guardado marca las que cambió
            shut={layout.folded(key) !== list}
            onToggle={() => layout.toggleFold(key)}
          />
        );
      })}
    </SortList>
  );
}

const tag =
  "bg-wiki-control border-wiki-glass-line text-wiki-soft inline-flex items-center gap-1 rounded-full border px-2 py-px text-[11.5px] font-bold whitespace-nowrap";
const listItem =
  "border-wiki-line hover:bg-wiki-hover flex min-h-[38px] flex-col justify-center gap-1.5 border-b px-1.5 py-1 last:border-b-0 pointer-coarse:min-h-12";
const cardItem = `${sheetTile} flex min-w-0 flex-col gap-2`;

/** La primera línea con texto de una descripción. */
function firstLine(text: string): string {
  return (
    withoutLinkMarks(text)
      .split("\n")
      .map((line) => line.trim())
      .find(Boolean) ?? ""
  );
}

const CLAMP_LINES = 10;

/** Si va a ocupar más de unas 10 líneas (contando unas 70 letras por línea). */
function isLong(text: string): boolean {
  const lines = withoutLinkMarks(text)
    .split("\n")
    .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 70)), 0);
  return lines > CLAMP_LINES;
}

function Description({ text }: { text: string }) {
  const t = es.abilities.look;
  const [more, setMore] = useState(false);
  const long = isLong(text);
  return (
    <div className="flex flex-col items-start">
      <div
        className={`text-wiki-soft w-full text-sm leading-relaxed break-words whitespace-pre-wrap ${long && !more ? "line-clamp-10" : ""}`}
      >
        <LinkedText text={text} />
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore(!more)}
          className="text-wiki-link text-sm hover:underline pointer-coarse:min-h-11"
        >
          {more ? t.seeLess : t.seeMore}
        </button>
      )}
    </div>
  );
}

function AbilityCard({
  ability,
  href,
  costContext,
  use,
  onStar,
  list,
  image,
  shut,
  onToggle,
}: {
  ability: AbilitySummary | SheetAbility;
  href: string;
  costContext: CostContext;
  /** Quien puede usar; nulo si no (un compañero, o «Ver como…»). */
  use: AbilityUse | null;
  /** Marca o quita de las favoritas; nulo si quien mira no puede. */
  onStar: ((id: string, starred: boolean) => void) | null;
  list: boolean;
  /** Su imagen, si tiene (la que estaba bajo su título en lo importado). */
  image: ImageInfo | null;
  shut: boolean;
  onToggle: () => void;
}) {
  const t = es.abilities.look;
  const full = "costs" in ability ? ability : null;
  const costs = full ? costSummary(full.costs, costContext) : "";
  const nature = natureOf(full ?? ability);
  const summary = firstLine(ability.description);
  const range = ability.rangeText;
  const tags =
    nature || ability.level !== null || costs || (full && full.usesMax !== null) || range ? (
      <span className={`flex gap-1 ${shut ? "shrink-0" : "flex-wrap"}`}>
        {nature && <NatureTag nature={nature} />}
        {ability.level !== null && <span className={tag}>{es.abilities.level(ability.level)}</span>}
        {costs && <span className={tag}>{costs}</span>}
        {full && full.usesMax !== null && full.usesCurrent !== null && (
          <span className={`${tag} tabular-nums`}>
            {es.abilities.uses(full.usesCurrent, full.usesMax)}
          </span>
        )}
        {!shut && range && <span className={`${tag} whitespace-normal`}>{range}</span>}
      </span>
    ) : null;
  const small = list || shut;
  return (
    <SortItem
      as="li"
      id={ability.id}
      className={list ? listItem : `${cardItem} ${shut ? "px-3 py-1.5" : "p-4"}`}
    >
      <div className="flex items-center gap-2.5">
        <SortHandle kind="ability" id={ability.id} label={ability.name} className="-mx-1.5" />
        {image ? (
          // URL firmada que caduca en 1 h: next/image no la puede optimizar ni guardar en caché
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image.thumbUrl}
            alt=""
            className={`shrink-0 object-cover ${small ? "size-6 rounded-md" : "size-14 rounded-lg"}`}
          />
        ) : (
          <span
            className={`bg-wiki-accent-tint text-wiki-accent grid shrink-0 place-items-center ${small ? "size-[22px] rounded-md" : "size-9 rounded-lg"}`}
          >
            <SparkleIcon size={small ? 13 : 18} aria-hidden />
          </span>
        )}
        <Link
          href={href}
          scroll={false}
          className={`font-bold hover:underline ${small ? "truncate text-[13.5px]" : "text-base break-words"} ${shut && summary ? "max-w-[55%] shrink-0" : "min-w-0 flex-1"}`}
        >
          {ability.name}
        </Link>
        {shut && summary && (
          <span className="text-wiki-muted min-w-0 flex-1 truncate text-xs">{summary}</span>
        )}
        {shut && tags}
        {full && onStar && (
          <StarToggle
            name={full.name}
            starred={full.starred}
            disabled={false}
            onToggle={() => onStar(full.id, !full.starred)}
          />
        )}
        {full && use && (
          <UseButton ability={full} pending={use.busy} onUse={() => use.use(full.id)} />
        )}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!shut}
          aria-label={shut ? t.expand(ability.name) : t.collapse(ability.name)}
          title={shut ? es.sheets.layout.unfold : es.sheets.layout.fold}
          className="text-wiki-muted hover:bg-wiki-hover hover:text-wiki-text rounded-wiki -mr-1 grid size-7 shrink-0 place-items-center pointer-coarse:size-11"
        >
          <CaretDownIcon
            size={16}
            aria-hidden
            className={`transition-transform motion-reduce:transition-none ${shut ? "-rotate-90" : ""}`}
          />
        </button>
      </div>
      {!shut && (tags || ability.description) && (
        <div className={`flex flex-col gap-2 ${list ? "pb-1.5 pl-8" : ""}`}>
          {tags}
          {ability.description && <Description text={ability.description} />}
        </div>
      )}
    </SortItem>
  );
}
