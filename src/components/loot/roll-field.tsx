"use client";

import { useId, useState } from "react";
import { DiceFiveIcon } from "@/components/icons/dice-five";
import { IconButton } from "@/components/shell/ui";
import { parseRoll, type RollId, ROLLS, SIDES } from "@/engines/loot/chest";
import { esLoot as t } from "@/i18n/loot";

/** Un dado: se escribe lo que salió en la mesa o se tira acá. */
export function RollField({
  id,
  roll,
  onRoll,
  onReroll,
}: {
  id: RollId;
  roll: number | null;
  /** `null`: se borró. */
  onRoll: (roll: number | null) => void;
  onReroll: () => void;
}) {
  const { who } = ROLLS[id];
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const errorId = useId();
  const name = who === "gm" ? t.byGm : t.byPlayer;

  // Se guarda al salir o con Enter: al escribir «48» no pasa antes por «4»
  const commit = () => {
    if (draft === null) return;
    const value = parseRoll(draft);
    const wrong = draft.trim() !== "" && value === null;
    setBad(wrong);
    if (wrong) return;
    setDraft(null);
    if (value !== roll) onRoll(value);
  };

  return (
    <span className="flex shrink-0 items-center gap-1">
      <span className="flex flex-col">
        <input
          type="text"
          inputMode="numeric"
          aria-label={t.rollLabel(t.steps[id], name, SIDES)}
          aria-invalid={bad}
          aria-describedby={bad ? errorId : undefined}
          placeholder={`d${SIDES}`}
          value={draft ?? roll ?? ""}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => event.key === "Enter" && commit()}
          className={`bg-wiki-bg rounded-wiki min-h-11 w-16 border px-2 text-center text-base tabular-nums md:min-h-9 md:text-sm ${
            bad
              ? "border-wiki-danger"
              : who === "player" && roll === null
                ? "border-wiki-accent"
                : "border-wiki-border"
          }`}
        />
        {bad && (
          <span id={errorId} role="alert" className="text-wiki-danger text-xs">
            {t.badRoll(SIDES)}
          </span>
        )}
      </span>
      <IconButton
        icon={DiceFiveIcon}
        label={t.reroll(t.steps[id], name)}
        onClick={() => {
          setDraft(null);
          setBad(false);
          onReroll();
        }}
      />
    </span>
  );
}
