"use client";

import { GiftIcon } from "@/components/icons/gift";
import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import type { SheetInventory, SheetItem } from "@/lib/sheets/inventory";
import { parseNumberInput } from "@/lib/sheets/variables";
import { sendSheetItem } from "@/server/actions/inventory";

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

/** Dar a otro personaje de la partida. Llega recién cuando el otro acepta. */
export function GiveForm({
  worldSlug,
  item,
  mates,
  closeHref,
}: {
  worldSlug: string;
  item: Pick<SheetItem, "id" | "name" | "quantity">;
  mates: SheetInventory["mates"];
  closeHref: string;
}) {
  const t = es.inventory.give;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(mates[0]?.sheetId ?? "");
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  if (mates.length === 0 || item.quantity < 1) return null;
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link flex items-center gap-1 text-sm hover:underline"
      >
        <GiftIcon size={14} aria-hidden /> {t.open}
      </button>
    );
  }
  return (
    <form
      aria-label={t.title(item.name)}
      className="flex w-full flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = parseNumberInput(quantity);
        const amount = parsed.ok ? parsed.value : null;
        if (amount === null || !Number.isInteger(amount) || amount < 1 || amount > item.quantity) {
          setError(t.howMany(item.quantity));
          return;
        }
        setError(null);
        startTransition(async () => {
          const outcome = await sendSheetItem({
            worldSlug,
            itemId: item.id,
            toSheetId: to,
            quantity: amount,
          });
          if (!outcome.ok) {
            setError(outcome.error);
            return;
          }
          router.replace(closeHref, { scroll: false });
          router.refresh();
        });
      }}
    >
      <label className="flex items-center gap-1 text-sm">
        {t.to}
        <select value={to} onChange={(event) => setTo(event.target.value)} className={input}>
          {mates.map((mate) => (
            <option key={mate.sheetId} value={mate.sheetId}>
              {mate.characterName}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1 text-sm">
        {t.quantity}
        <input
          inputMode="numeric"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          className={`${input} w-16 text-right tabular-nums`}
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="text-wiki-link text-sm hover:underline disabled:opacity-50"
      >
        {t.confirm}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-wiki-muted text-sm hover:underline"
      >
        {es.inventory.cancel}
      </button>
      {error && (
        <p role="alert" className="text-wiki-danger w-full text-xs">
          {error}
        </p>
      )}
    </form>
  );
}
