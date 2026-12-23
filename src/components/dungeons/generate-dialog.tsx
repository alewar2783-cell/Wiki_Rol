"use client";

import { DiceFiveIcon } from "@/components/icons/dice-five";
import { XIcon } from "@/components/icons/x";
import { useState } from "react";
import { esDungeons } from "@/i18n/dungeons";
import {
  MAX_GENERATE_ROOMS,
  MAX_GENERATE_SEED,
  MIN_GENERATE_ROOMS,
  parseGenerateInput,
} from "@/lib/dungeons/generate-input";
import { generateFloorContent } from "@/server/actions/dungeons";

const t = esDungeons.generate;

const DEFAULT_ROOMS = 8;
const SEED_ID = "generate-seed";

/** Lo que dejó la última generación: cuántas salas entraron, cuántas se pidieron y con qué semilla. */
export type GenerateResult = { placed: number; requested: number; seed: number };

type ViewProps = {
  roomCount: string;
  seed: string;
  /** El piso no tiene salas: no hay nada que reemplazar, así que no se avisa. */
  floorIsEmpty: boolean;
  /** Rellenar también cada sala con contenido (descripción, medidas, pines…). */
  withContent: boolean;
  pending: boolean;
  error: string | null;
  result: GenerateResult | null;
  onRoomCount: (value: string) => void;
  onSeed: (value: string) => void;
  onWithContent: (value: boolean) => void;
  onRandom: () => void;
  onSubmit: () => void;
  onClose: () => void;
};

const control = "border-wiki-border bg-wiki-bg rounded-wiki border px-2 py-1 text-sm";
const label = "text-wiki-muted text-xs tracking-wide uppercase";
const smallButton =
  "border-wiki-border bg-wiki-panel hover:bg-wiki-canvas rounded-wiki inline-flex items-center gap-1 border px-2 py-1 text-sm disabled:opacity-40";

const resultText = ({ placed, requested }: GenerateResult) => {
  if (placed === 0) return t.placedNone;
  return placed < requested ? t.placedOf(placed, requested) : t.placed(placed);
};

// El panel para generar un piso (vista pura): cantidad de salas, semilla y el aviso de que se reemplaza lo que hay.
export function GenerateDialogView({
  roomCount,
  seed,
  floorIsEmpty,
  withContent,
  pending,
  error,
  result,
  onRoomCount,
  onSeed,
  onWithContent,
  onRandom,
  onSubmit,
  onClose,
}: ViewProps) {
  return (
    <section
      data-generate-dialog=""
      role="group"
      aria-label={t.title}
      className="border-wiki-border bg-wiki-bg rounded-wiki flex flex-col gap-3 border p-3 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">{t.title}</h3>
        <button
          type="button"
          aria-label={t.close}
          disabled={pending}
          onClick={onClose}
          className="text-wiki-muted hover:text-wiki-text disabled:opacity-40"
        >
          <XIcon size={16} aria-hidden />
        </button>
      </div>
      <p className="text-wiki-muted text-xs">{t.intro}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
        className="flex flex-col gap-3"
      >
        <label className="flex flex-col gap-1">
          <span className={label}>{t.rooms}</span>
          <input
            data-generate-rooms=""
            type="number"
            min={MIN_GENERATE_ROOMS}
            max={MAX_GENERATE_ROOMS}
            value={roomCount}
            onChange={(event) => onRoomCount(event.target.value)}
            className={control}
          />
        </label>
        <div className="flex flex-col gap-1">
          <label htmlFor={SEED_ID} className={label}>
            {t.seed}
          </label>
          <div className="flex gap-2">
            <input
              id={SEED_ID}
              data-generate-seed=""
              type="number"
              min={0}
              max={MAX_GENERATE_SEED}
              value={seed}
              onChange={(event) => onSeed(event.target.value)}
              className={`${control} min-w-0 flex-1`}
            />
            <button
              type="button"
              data-generate-random=""
              onClick={onRandom}
              className={smallButton}
            >
              <DiceFiveIcon size={14} aria-hidden /> {t.random}
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2">
          <input
            data-generate-content=""
            type="checkbox"
            checked={withContent}
            disabled={pending}
            onChange={(event) => onWithContent(event.target.checked)}
          />
          <span>{t.withContent}</span>
        </label>
        {!floorIsEmpty && (
          <p role="note" data-generate-warning="" className="text-wiki-warning text-xs">
            {t.replaceWarning}
          </p>
        )}
        <button
          type="submit"
          data-generate-submit=""
          disabled={pending}
          className={`${smallButton} self-start`}
        >
          {pending ? t.submitting : t.submit}
        </button>
      </form>
      <p role="alert" className="text-wiki-danger text-xs empty:hidden">
        {error}
      </p>
      {result && (
        <p data-generate-result="" role="status" className="text-xs">
          {resultText(result)} {t.seedUsed(result.seed)}
        </p>
      )}
    </section>
  );
}

type Props = {
  worldSlug: string;
  floorId: string;
  floorIsEmpty: boolean;
  onClose: () => void;
  /** Se llama tras generar bien: lo que la pantalla tenía elegido ya no existe. */
  onGenerated: (floorId: string) => void;
};

const randomSeed = () => Math.floor(Math.random() * (MAX_GENERATE_SEED + 1));

// Generar un piso: reemplaza todo su contenido (la acción lo hace en una sola transacción).
export function GenerateDialog({ worldSlug, floorId, floorIsEmpty, onClose, onGenerated }: Props) {
  const [roomCount, setRoomCount] = useState(String(DEFAULT_ROOMS));
  const [seed, setSeed] = useState(() => String(randomSeed()));
  const [withContent, setWithContent] = useState(true);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    setError(null);
    const parsed = parseGenerateInput(roomCount, seed);
    if (!parsed.ok) {
      setResult(null);
      setError(esDungeons.errors.invalid);
      return;
    }
    const { roomCount: requested, seed: usedSeed } = parsed;
    setPending(true);
    try {
      const outcome = await generateFloorContent({
        worldSlug,
        floorId,
        roomCount: requested,
        seed: usedSeed,
        withContent,
      });
      if (outcome.ok) {
        setResult({ placed: outcome.placed, requested, seed: usedSeed });
        onGenerated(floorId);
      } else {
        setResult(null);
        setError(outcome.error);
      }
    } catch {
      setResult(null);
      setError(esDungeons.errors.failed);
    } finally {
      setPending(false);
    }
  };

  return (
    <GenerateDialogView
      roomCount={roomCount}
      seed={seed}
      floorIsEmpty={floorIsEmpty}
      withContent={withContent}
      pending={pending}
      error={error}
      result={result}
      onRoomCount={setRoomCount}
      onSeed={setSeed}
      onWithContent={setWithContent}
      onRandom={() => setSeed(String(randomSeed()))}
      onSubmit={() => void submit()}
      onClose={onClose}
    />
  );
}
