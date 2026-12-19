"use client";

import { PlusIcon } from "@/components/icons/plus";
import { XIcon } from "@/components/icons/x";
import { es } from "@/i18n/es";
import { type AbilityCost, type CostContext, costText } from "@/lib/sheets/abilities";
import { NumberBox } from "../sheet-field";

// Hasta 5 costos: un recurso de la ficha o una cantidad de uno de sus objetos.

const MAX_COSTS = 5;
const select = "border-wiki-border bg-wiki-bg rounded-wiki min-w-0 border px-1.5 py-0.5 text-sm";

export function CostsEditor({
  costs,
  context,
  onChange,
  onInvalid,
}: {
  costs: AbilityCost[];
  context: CostContext;
  onChange: (costs: AbilityCost[]) => void;
  onInvalid?: () => void;
}) {
  const t = es.abilities.costsEditor;
  const resources = context.fields.filter((field) => field.kind === "resource");
  const replace = (index: number, cost: AbilityCost) =>
    onChange(costs.map((one, at) => (at === index ? cost : one)));
  const firstResource = resources[0];
  const firstItem = context.items[0];
  const fresh: AbilityCost | null = firstResource
    ? { kind: "resource", key: firstResource.key, amount: 1 }
    : firstItem
      ? { kind: "item", itemId: firstItem.id, amount: 1 }
      : null;

  return (
    <div className="flex flex-col gap-1">
      {costs.length === 0 && <p className="text-wiki-muted text-xs">{t.none}</p>}
      {costs.map((cost, index) => {
        const { text, broken } = costText(cost, context);
        return (
          <div key={index} className="flex flex-wrap items-center gap-1 text-sm">
            <select
              aria-label={t.kind}
              value={cost.kind}
              onChange={(event) => {
                const kind = event.target.value;
                if (kind === "resource" && firstResource) {
                  replace(index, { kind: "resource", key: firstResource.key, amount: cost.amount });
                } else if (kind === "item" && firstItem) {
                  replace(index, { kind: "item", itemId: firstItem.id, amount: cost.amount });
                }
              }}
              className={select}
            >
              <option value="resource">{t.resource}</option>
              <option value="item">{t.item}</option>
            </select>
            {cost.kind === "resource" ? (
              <select
                aria-label={t.target}
                value={cost.key}
                onChange={(event) => replace(index, { ...cost, key: event.target.value })}
                className={select}
              >
                {broken && <option value={cost.key}>{cost.key}</option>}
                {resources.map((field) => (
                  <option key={field.key} value={field.key}>
                    {field.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label={t.target}
                value={cost.itemId}
                onChange={(event) => replace(index, { ...cost, itemId: event.target.value })}
                className={select}
              >
                {broken && <option value={cost.itemId}>?</option>}
                {context.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            )}
            <NumberBox
              label={t.amount}
              value={cost.amount}
              disabled={false}
              min={1}
              onCommit={(value) => {
                if (value === null || !Number.isInteger(value)) onInvalid?.();
                else replace(index, { ...cost, amount: value });
              }}
              onInvalid={() => onInvalid?.()}
            />
            {broken && (
              <span role="status" className="text-wiki-warning text-xs">
                {text} · {t.broken}
              </span>
            )}
            <button
              type="button"
              aria-label={t.remove(text)}
              onClick={() => onChange(costs.filter((_, at) => at !== index))}
              className="text-wiki-muted hover:text-wiki-danger p-0.5"
            >
              <XIcon size={14} aria-hidden />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        disabled={costs.length >= MAX_COSTS || !fresh}
        onClick={() => fresh && onChange([...costs, fresh])}
        className="text-wiki-link flex items-center gap-1 self-start text-sm hover:underline disabled:opacity-50"
      >
        <PlusIcon size={14} aria-hidden /> {t.add}
      </button>
      {!fresh && <p className="text-wiki-muted text-xs">{t.noTargets}</p>}
    </div>
  );
}
