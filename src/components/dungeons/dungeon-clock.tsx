"use client";

import type { FormEvent } from "react";
import { esDungeons } from "@/i18n/dungeons";
import {
  clockInput,
  type DungeonClock,
  MAX_ENCOUNTERS_TEXT,
  readCount,
} from "@/lib/dungeons/clock";
import { advanceTurn, saveClock } from "@/server/actions/dungeon-clock";
import { useDungeonRun } from "./use-dungeon-run";

const t = esDungeons.play.clock;
const control = "border-wiki-border bg-wiki-bg rounded-wiki min-h-11 w-full border px-2";

/** Los turnos de la mazmorra en esta partida: cuántos pasaron, la luz que queda y si apareció algo. Solo del GM. */
export function DungeonClockPanel({
  worldSlug,
  dungeonId,
  clock,
}: {
  worldSlug: string;
  dungeonId: string;
  /** `null` = no se pudo leer. */
  clock: DungeonClock | null;
}) {
  const { run, error, setError, pending } = useDungeonRun();
  if (!clock) {
    return (
      <p role="status" className="text-wiki-warning text-xs">
        {t.readFailed}
      </p>
    );
  }

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const fields = clockInput.safeParse({
      turn: readCount(text("turn"), 0),
      lightLeft: readCount(text("light"), null),
      encounterEvery: readCount(text("every"), 0),
      encounterDie: readCount(text("die"), 6),
      encounters: text("encounters"),
    });
    if (!fields.success) return setError(t.invalid);
    void run(() => saveClock({ worldSlug, dungeonId, ...fields.data }));
  };

  return (
    <section data-dungeon-clock="" className="flex flex-col gap-2 text-sm">
      <h3 className="font-bold">{t.title}</h3>
      <p data-clock-turn="">
        {t.turn(clock.turn)}
        {clock.lightLeft !== null && (
          <span className={clock.lightLeft === 0 ? "text-wiki-warning font-bold" : ""}>
            {" · "}
            {t.light(clock.lightLeft)}
          </span>
        )}
      </p>
      {clock.lastRoll !== null && (
        <p data-clock-roll="" role="status" className="break-words">
          {clock.lastRoll === 1 ? (
            <strong>{t.encounter(clock.lastEncounter)}</strong>
          ) : (
            t.noEncounter(clock.lastRoll, clock.encounterDie)
          )}
        </p>
      )}
      <button
        type="button"
        data-clock-advance=""
        disabled={pending}
        onClick={() => void run(() => advanceTurn({ worldSlug, dungeonId }))}
        className="btn min-h-11 self-start"
      >
        {t.advance}
      </button>
      <details>
        <summary data-clock-settings="" className="flex min-h-11 cursor-pointer items-center">
          {t.settings}
        </summary>
        {/* Al llegar datos nuevos el formulario arranca de cero con ellos */}
        <form key={JSON.stringify(clock)} onSubmit={save} className="flex flex-col gap-3 pt-2">
          <div className="grid grid-cols-2 gap-2">
            <Count name="turn" label={t.turnField} value={clock.turn} />
            <Count name="light" label={t.lightField} value={clock.lightLeft} />
            <Count name="every" label={t.everyField} value={clock.encounterEvery} />
            <Count name="die" label={t.dieField} value={clock.encounterDie} />
          </div>
          <p className="text-wiki-muted text-xs">{t.settingsHint}</p>
          <label className="flex flex-col gap-1">
            <span className="text-wiki-muted text-xs">{t.encountersField}</span>
            <textarea
              name="encounters"
              rows={4}
              maxLength={MAX_ENCOUNTERS_TEXT}
              defaultValue={clock.encounters}
              placeholder={t.encountersPlaceholder}
              className={control}
            />
          </label>
          <button
            type="submit"
            data-clock-save=""
            disabled={pending}
            className="btn min-h-11 self-start"
          >
            {t.save}
          </button>
        </form>
      </details>
      <p role="alert" className="text-wiki-danger empty:hidden">
        {error}
      </p>
    </section>
  );
}

function Count({ name, label, value }: { name: string; label: string; value: number | null }) {
  return (
    <label className="flex flex-col justify-end gap-1">
      <span className="text-wiki-muted text-xs">{label}</span>
      <input name={name} inputMode="numeric" defaultValue={value ?? ""} className={control} />
    </label>
  );
}
