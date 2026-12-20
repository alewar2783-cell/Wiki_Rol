"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { coinConversion } from "@/lib/sheets/inventory";
import { parseNumberInput, type SheetField } from "@/lib/sheets/variables";
import { convertSheetCurrency } from "@/server/actions/inventory";

// Convertir monedas: antes de confirmar se ve cuánto se usa y cuánto se recibe. Lo que no alcanza
// para una moneda queda donde estaba.

const input = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

export function ConvertForm({
  worldSlug,
  sheetId,
  coins,
}: {
  worldSlug: string;
  sheetId: string;
  coins: SheetField[];
}) {
  const t = es.inventory.convert;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(coins[0]?.key ?? "");
  const [to, setTo] = useState(coins[1]?.key ?? "");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-wiki-link self-start text-sm hover:underline"
      >
        {t.open}
      </button>
    );
  }

  const source = coins.find((coin) => coin.key === from);
  const target = coins.find((coin) => coin.key === to);
  const parsed = parseNumberInput(amount);
  const value = parsed.ok ? parsed.value : null;
  const preview =
    source &&
    target &&
    source !== target &&
    value !== null &&
    Number.isSafeInteger(value) &&
    value >= 1
      ? coinConversion(value, source.config.coin_value ?? 0, target.config.coin_value ?? 0)
      : null;

  const coinSelect = (label: string, current: string, onPick: (key: string) => void) => (
    <label className="flex items-center gap-1 text-sm">
      {label}
      <select value={current} onChange={(event) => onPick(event.target.value)} className={input}>
        {coins.map((coin) => (
          <option key={coin.key} value={coin.key}>
            {coin.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <form
      aria-label={t.title}
      className="border-wiki-border rounded-wiki flex flex-col gap-2 border p-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!preview || value === null) return;
        setError(null);
        startTransition(async () => {
          const outcome = await convertSheetCurrency({
            worldSlug,
            sheetId,
            from,
            to,
            amount: value,
          });
          if (!outcome.ok) {
            setError(outcome.error);
            return;
          }
          setAmount("");
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-sm">
          {t.amount}
          <input
            inputMode="numeric"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={`${input} w-24 text-right tabular-nums`}
          />
        </label>
        {coinSelect(t.from, from, setFrom)}
        {coinSelect(t.to, to, setTo)}
      </div>
      {preview && source && target && (
        <p role="status" className="text-wiki-muted text-sm">
          {preview.received > 0
            ? t.preview(preview.used, source.label, preview.received, target.label)
            : t.tooLittle}
        </p>
      )}
      {error && (
        <p role="alert" className="text-wiki-danger text-sm">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={busy || !preview || preview.received === 0}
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
      </div>
    </form>
  );
}
