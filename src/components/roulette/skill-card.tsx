import { EyeIcon } from "@/components/icons/eye";
import { EyeSlashIcon } from "@/components/icons/eye-slash";
import { FlameIcon } from "@/components/icons/flame";
import { SparkleIcon } from "@/components/icons/sparkle";
import { useState } from "react";
import { RANK_INFO, type DrawKind, type Rank, type Skill } from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { kindLabel } from "@/lib/roulette/text";
import { RankBadge } from "./rank-badge";

const words = esRoulette;

type Props = {
  skill: Skill;
  /** Cómo salió (si viene de una tirada). */
  kind?: DrawKind;
  /** Rango que eligió la tabla, si hubo fallback. */
  rolledRank?: Rank;
  /** Nombre de la tabla, en tiradas extra. */
  tableName?: string;
};

const KIND_ICON = { pity: SparkleIcon, extra: SparkleIcon, sacrifice: FlameIcon } as const;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-wiki bg-wiki-canvas px-3 py-2">
      <dt className="text-[0.68rem] font-semibold tracking-wider text-wiki-muted uppercase">
        {label}
      </dt>
      <dd className="text-sm break-words">{value}</dd>
    </div>
  );
}

/** Tarjeta detallada de una habilidad. */
export function SkillCard({ skill, kind, rolledRank, tableName }: Props) {
  const KindIcon = kind && kind !== "normal" ? KIND_ICON[kind] : null;
  const [showGmNotes, setShowGmNotes] = useState(false);
  const info = RANK_INFO[skill.rank];
  const extra = Object.entries(skill.extra ?? {});
  // Solo los datos que la habilidad tiene: las importadas del documento suelen traer pocos.
  const stats = (
    [
      [words.card.cost, skill.cost],
      [words.card.cooldown, skill.cooldown],
      [words.card.range, skill.range],
      [words.card.duration, skill.duration],
    ] as const
  ).filter(([, value]) => value !== "");
  const hadFallback = rolledRank !== undefined && rolledRank !== skill.rank;

  return (
    <div data-rank={skill.rank} className="card-frame">
      <article className="overflow-hidden rounded-[calc(var(--wiki-radius)+4px)] bg-wiki-panel">
        <header className="relative flex items-center gap-3 bg-wiki-header px-4 py-4">
          <div className="rank-fill absolute inset-x-0 top-0 h-1" />
          <RankBadge rank={skill.rank} size="lg" />
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-widest text-(--rank) uppercase">
              {words.rarity(words.rarities[skill.rank], info.level)}
            </p>
            <h2 className="font-display text-xl leading-tight font-bold text-balance text-wiki-header-fg">
              {skill.name}
            </h2>
            <p className="text-sm text-wiki-muted">{skill.actionType}</p>
          </div>
        </header>

        <div className="flex flex-col gap-4 px-4 py-4">
          {kind && KindIcon ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-wiki-accent">
              <KindIcon size={16} aria-hidden />
              {kindLabel(kind, tableName)}
            </p>
          ) : null}
          {hadFallback ? (
            <p className="text-sm text-wiki-warning">
              {words.card.fallback(rolledRank, skill.rank)}
            </p>
          ) : null}

          {skill.tags.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {skill.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full border border-[color-mix(in_srgb,var(--rank)_45%,transparent)] px-2.5 py-0.5 text-xs text-(--rank)"
                >
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}

          {skill.description ? (
            <p className="text-[0.95rem] whitespace-pre-line text-wiki-muted italic">
              {skill.description}
            </p>
          ) : null}

          <section className="rounded-wiki border-l-2 border-(--rank) bg-wiki-canvas px-3 py-2.5">
            <h3 className="text-[0.68rem] font-semibold tracking-wider text-wiki-muted uppercase">
              {words.card.effect}
            </h3>
            <p className="text-[0.95rem] whitespace-pre-line">{skill.effect}</p>
          </section>

          {stats.length > 0 || skill.requirements || extra.length > 0 ? (
            <dl className="grid grid-cols-2 gap-2">
              {stats.map(([label, value]) => (
                <Stat key={label} label={label} value={value} />
              ))}
              {skill.requirements ? (
                <div className="col-span-2">
                  <Stat label={words.card.requirements} value={skill.requirements} />
                </div>
              ) : null}
              {extra.map(([label, value]) => (
                <Stat key={label} label={label} value={value} />
              ))}
            </dl>
          ) : null}

          {skill.gmNotes ? (
            <section>
              <button
                type="button"
                onClick={() => setShowGmNotes((shown) => !shown)}
                aria-expanded={showGmNotes}
                className="flex min-h-11 items-center gap-2 text-sm text-wiki-muted hover:text-wiki-text md:min-h-0"
              >
                {showGmNotes ? (
                  <EyeSlashIcon size={16} aria-hidden />
                ) : (
                  <EyeIcon size={16} aria-hidden />
                )}
                {showGmNotes ? words.card.hideGmNotes : words.card.showGmNotes}
              </button>
              {showGmNotes ? (
                <p className="mt-2 rounded-wiki border border-dashed border-wiki-danger px-3 py-2 text-sm whitespace-pre-line">
                  <span className="font-semibold text-wiki-danger">{words.card.gmNotes}: </span>
                  {skill.gmNotes}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
      </article>
    </div>
  );
}
