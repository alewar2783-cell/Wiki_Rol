import { esUsage } from "@/i18n/usage";
import { formatBytes } from "@/lib/export/format";
import { leftoverBytes, type MyUsage, nearlyFull, usedPart } from "@/lib/usage";

const t = esUsage.mine;

/** Panel de quien crea mundos: cuántos tiene y cuánto ocupa cada uno. A un jugador ni se le dibuja. */
export function MyUsagePanel({ usage }: { usage: MyUsage }) {
  const { bytes, maxBytes, maxWorlds, worlds } = usage;
  const left = leftoverBytes(usage);
  const full = maxBytes !== null && bytes >= maxBytes;
  return (
    <section
      aria-label={t.title}
      className="wiki-glass flex w-full max-w-[34rem] flex-col gap-2 p-3 text-sm"
    >
      <h2 className="font-bold">{t.title}</h2>
      <p>
        {t.worlds(worlds.length, maxWorlds)} ·{" "}
        {t.files(formatBytes(bytes), maxBytes === null ? null : formatBytes(maxBytes))}
      </p>
      {maxBytes !== null && (
        <div
          role="meter"
          aria-label={t.meter}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(usedPart(bytes, maxBytes) * 100)}
          className="bg-wiki-border h-2 w-full overflow-hidden rounded"
        >
          <div
            className="bg-wiki-accent h-full"
            style={{ width: `${usedPart(bytes, maxBytes) * 100}%` }}
          />
        </div>
      )}
      {nearlyFull(bytes, maxBytes) && (
        <p className="text-wiki-danger text-xs">{full ? t.full : t.warn}</p>
      )}
      {(worlds.length > 0 || left > 0) && (
        <ul className="text-wiki-muted text-xs">
          {worlds.map((world) => (
            <li key={world.id} className="flex gap-3">
              <span className="min-w-0 flex-1 truncate">
                {world.name}
                {world.state !== "active" && ` (${t.state[world.state]})`}
              </span>
              <span className="shrink-0">{formatBytes(world.bytes)}</span>
            </li>
          ))}
          {left > 0 && (
            <li className="flex gap-3">
              <span className="min-w-0 flex-1 truncate">{t.leftover}</span>
              <span className="shrink-0">{formatBytes(left)}</span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
