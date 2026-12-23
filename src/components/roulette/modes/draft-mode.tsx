import { MinusIcon } from "@/components/icons/minus";
import { PlusIcon } from "@/components/icons/plus";
import { useEffect, useRef, useState } from "react";
import { DRAFT_MAX, DRAFT_MIN, type Outcome } from "@/lib/roulette";
import { esRoulette } from "@/i18n/roulette";
import { Sheet } from "../sheet";
import { SkillCard } from "../skill-card";
import { motionFactor, type ModeProps } from "./types";

const words = esRoulette;

const FLIP_MS = 700;
const SHOW_MS = 1100; // en la carta única: tiempo ya volteada antes de abrir la tarjeta completa
const PEEK_MS = 250; // pausa tras voltear antes de abrir el detalle

const STEP_BUTTON =
  "flex size-11 items-center justify-center rounded-wiki border border-wiki-border text-wiki-text hover:border-wiki-accent hover:text-wiki-accent disabled:opacity-30";
const MAIN_BUTTON =
  "rounded-wiki border-2 border-wiki-accent min-h-11 px-6 py-2 font-display font-bold text-wiki-accent hover:bg-wiki-accent hover:text-wiki-bg";

/** Reparte las cartas en filas: hasta 3 en una; 4 como 2+2; 5 como 3+2. */
function rowsOf(count: number): number[][] {
  const indexes = Array.from({ length: count }, (_, index) => index);
  if (count <= 3) return [indexes];
  const first = count === 4 ? 2 : 3;
  return [indexes.slice(0, first), indexes.slice(first)];
}

type CardProps = {
  option: Outcome | null; // null: carta del mazo, sin habilidad detrás
  isFaceUp: boolean;
  label: string;
  dealOrder: number;
  factor: number;
  onClick?: () => void;
  tilt?: number;
};

function Card({ option, isFaceUp, label, dealOrder, factor, onClick, tilt }: CardProps) {
  const showFace = isFaceUp && option !== null;
  return (
    <button
      type="button"
      disabled={!onClick}
      onClick={onClick}
      aria-label={showFace ? `${label}: ${option.skill.name}` : label}
      className={`draft-card ${option ? "draft-card--dealt" : ""} ${showFace ? "draft-card--flipped" : ""}`}
      style={{
        animationDelay: `${dealOrder * 110 * factor}ms`,
        ...(tilt === undefined ? {} : { transform: `rotate(${tilt}deg)` }),
      }}
      {...(showFace ? { "data-rank": option.rank } : {})}
    >
      <span className="draft-card__inner" style={{ transitionDuration: `${FLIP_MS * factor}ms` }}>
        <span className="draft-card__face draft-card__back">
          <span className="font-display text-3xl font-black text-wiki-accent opacity-80">?</span>
        </span>
        <span className="draft-card__face draft-card__front rank-fill">
          {showFace ? (
            <>
              <span className="font-display text-4xl leading-none font-black">{option.rank}</span>
              <span className="line-clamp-3 px-1.5 text-center text-[11px] leading-tight font-semibold text-balance">
                {option.skill.name}
              </span>
            </>
          ) : null}
        </span>
      </span>
    </button>
  );
}

/** Mesa con las candidatas: se pueden voltear todas, ver su detalle y quedarse con una. */
function OfferBoard({
  offer,
  onChoose,
}: {
  offer: readonly Outcome[];
  onChoose: (option: Outcome) => void;
}) {
  const [faceUp, setFaceUp] = useState<ReadonlySet<number>>(new Set());
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [factor] = useState(motionFactor);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onCard = (index: number) => {
    clearTimeout(timer.current);
    if (faceUp.has(index)) {
      setOpenIndex(index);
      return;
    }
    setFaceUp((current) => new Set(current).add(index));
    // Primero se ve el giro; después se abre el detalle.
    timer.current = setTimeout(() => setOpenIndex(index), (FLIP_MS + PEEK_MS) * factor);
  };

  const open = openIndex === null ? undefined : offer[openIndex];
  const closeDetail = () => setOpenIndex(null);

  return (
    <>
      <div className="flex w-full flex-col items-center gap-3">
        {rowsOf(offer.length).map((row, rowIndex) => (
          <div key={rowIndex} className="flex w-full justify-center gap-3">
            {row.map((index) => (
              <Card
                key={index}
                option={offer[index] ?? null}
                isFaceUp={faceUp.has(index)}
                label={words.draft.cardLabel(index + 1)}
                dealOrder={index}
                factor={factor}
                onClick={() => onCard(index)}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="min-h-6 text-center text-sm text-balance text-wiki-muted" aria-live="polite">
        {words.draft.explore}
      </p>

      {open ? (
        <Sheet
          variant="card"
          title={open.skill.name}
          onClose={closeDetail}
          footer={
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onChoose(open)}
                className="btn btn-primary btn-lg"
              >
                {words.draft.choose}
              </button>
              {offer.length > 1 ? (
                <button type="button" onClick={closeDetail} className="btn btn-lg bg-wiki-canvas">
                  {words.draft.back}
                </button>
              ) : null}
            </div>
          }
        >
          <SkillCard
            skill={open.skill}
            kind={open.kind}
            rolledRank={open.rolledRank}
            {...(open.tableName === undefined ? {} : { tableName: open.tableName })}
          />
        </Sheet>
      ) : null}
    </>
  );
}

/** Una sola carta con el resultado ya decidido (así llega la tirada de la forja). */
function SingleCard({ outcome, onRevealed }: { outcome: Outcome; onRevealed: () => void }) {
  const [isFaceUp, setIsFaceUp] = useState(false);
  const [factor] = useState(motionFactor);

  useEffect(() => {
    if (!isFaceUp) return;
    const timer = setTimeout(onRevealed, (FLIP_MS + SHOW_MS) * factor);
    return () => clearTimeout(timer);
  }, [isFaceUp, factor, onRevealed]);

  return (
    <>
      <div className="flex w-full justify-center">
        <Card
          option={outcome}
          isFaceUp={isFaceUp}
          label={words.draft.cardLabel(1)}
          dealOrder={0}
          factor={factor}
          {...(isFaceUp ? {} : { onClick: () => setIsFaceUp(true) })}
        />
      </div>
      <p className="min-h-6 text-center text-sm text-wiki-muted" aria-live="polite">
        {isFaceUp ? words.draft.rank(outcome.rank) : words.draft.single}
      </p>
    </>
  );
}

/**
 * Draft de cartas: se reparten de 1 a 5 candidatas boca abajo, se voltean las que se quiera
 * y solo la que se elige sale de la bolsa. Las demás siguen disponibles.
 */
export function DraftMode({ outcome, onRevealed, draft }: ModeProps) {
  const { count, onCountChange, offer, onDeal, onChoose } = draft;

  if (outcome) {
    return (
      <div className="flex w-full flex-col items-center gap-5 py-6">
        <SingleCard outcome={outcome} onRevealed={onRevealed} />
      </div>
    );
  }

  if (offer) {
    return (
      <div className="flex w-full flex-col items-center gap-5 py-6">
        <OfferBoard key={offer[0]?.entryId} offer={offer} onChoose={onChoose} />
      </div>
    );
  }

  const middle = (count - 1) / 2;
  return (
    <div className="flex w-full flex-col items-center gap-5 py-6">
      <div className="draft-deck flex w-full justify-center">
        {Array.from({ length: count }, (_, index) => (
          <Card
            key={index}
            option={null}
            isFaceUp={false}
            label={words.draft.cardLabel(index + 1)}
            dealOrder={0}
            factor={1}
            tilt={(index - middle) * 6}
          />
        ))}
      </div>

      <div className={`items-center gap-3 ${onCountChange ? "flex" : "hidden"}`}>
        <span className="text-sm text-wiki-muted">{words.draft.count}</span>
        <button
          type="button"
          className={STEP_BUTTON}
          disabled={count <= DRAFT_MIN}
          onClick={() => onCountChange?.(count - 1)}
          aria-label={words.draft.fewer}
        >
          <MinusIcon size={16} aria-hidden />
        </button>
        <span
          className="w-5 text-center font-display text-xl font-bold tabular-nums"
          aria-live="polite"
        >
          {count}
        </span>
        <button
          type="button"
          className={STEP_BUTTON}
          disabled={count >= DRAFT_MAX}
          onClick={() => onCountChange?.(count + 1)}
          aria-label={words.draft.more}
        >
          <PlusIcon size={16} aria-hidden />
        </button>
      </div>

      <button type="button" onClick={onDeal} className={MAIN_BUTTON}>
        {words.draft.deal}
      </button>
      <p className="min-h-6 text-center text-sm text-balance text-wiki-muted">
        {words.draft.idle(count)}
      </p>
    </div>
  );
}
