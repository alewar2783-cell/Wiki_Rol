import Link from "next/link";
import { es } from "@/i18n/es";
import { auditTables } from "@/i18n/es-gm";
import type { AuditEntry } from "@/server/queries/sessions";
import { Initial, linedItem, linedList } from "./parts";

const when = new Intl.DateTimeFormat("es", { day: "numeric", month: "short" });
const t = es.audit;

/** Los últimos cambios del mundo, uno por renglón. Los filtros y el detalle están en la pantalla completa. */
export function AuditPeek({ entries, worldSlug }: { entries: AuditEntry[]; worldSlug: string }) {
  return (
    <>
      {entries.length === 0 ? (
        <p className="text-wiki-muted text-sm">{t.peekEmpty}</p>
      ) : (
        <ul className={linedList}>
          {entries.map((entry) => {
            const actor = entry.actor ?? t.system;
            return (
              <li key={entry.id} className={`${linedItem} text-[14px]`}>
                <Initial name={actor} />
                <span className="min-w-0 flex-1 break-words">
                  {actor} {(t.ops[entry.op] ?? entry.op).toLowerCase()}{" "}
                  {auditTables[entry.table] ?? entry.table}
                  {entry.pageTitle && (
                    <>
                      {" "}
                      <b className="font-semibold">{entry.pageTitle}</b>
                    </>
                  )}
                </span>
                <span className="text-wiki-muted ml-auto text-[12.5px] whitespace-nowrap">
                  {when.format(new Date(entry.at))} · {t.vias[entry.via] ?? entry.via}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Link href={`/w/${worldSlug}/auditoria`} className="btn btn-sm self-start max-md:min-h-11">
        {t.openFull}
      </Link>
    </>
  );
}
