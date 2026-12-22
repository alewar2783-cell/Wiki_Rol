import Link from "next/link";
import { BookBookmarkIcon } from "@/components/icons/book-bookmark";
import { FileTextIcon } from "@/components/icons/file-text";
import { FolderIcon } from "@/components/icons/folder";
import { SwordIcon } from "@/components/icons/sword";
import { es } from "@/i18n/es";
import { restorePage } from "@/server/actions/pages";
import { restoreCampaign, restorePlaythrough } from "@/server/actions/trash";
import type { TrashItem } from "@/server/queries/pages";
import type { TrashedScope } from "@/server/queries/trash";
import { linedItem, linedList, RowText } from "./parts";

const SHOWN = 6;
const when = new Intl.DateTimeFormat("es", { day: "numeric", month: "short" });
const purge = (iso: string) => es.trash.purgeOn(when.format(new Date(iso)));

/** Lo borrado, para restaurarlo de un toque. Borrar para siempre y vaciar están en la pantalla completa. */
export function TrashPeek({
  worldSlug,
  items,
  scopes,
}: {
  worldSlug: string;
  items: TrashItem[];
  scopes: TrashedScope[];
}) {
  const rows = [
    ...scopes.map((scope) => ({
      id: scope.id,
      icon: scope.kind === "campaign" ? BookBookmarkIcon : SwordIcon,
      name: scope.name,
      hint: `${scope.kind === "campaign" ? es.trash.campaign : es.trash.playthrough} · ${purge(scope.purgeAt)}`,
      action: scope.kind === "campaign" ? restoreCampaign : restorePlaythrough,
      field: "id",
    })),
    ...items.map((item) => ({
      id: item.id,
      icon: item.kind === "folder" ? FolderIcon : FileTextIcon,
      name: item.title,
      hint: `${item.innerCount > 0 ? `${es.pages.trashInner(item.innerCount)} · ` : ""}${purge(item.purgeAt)}`,
      action: restorePage,
      field: "pageId",
    })),
  ];
  return (
    <>
      {rows.length === 0 ? (
        <p className="text-wiki-muted text-sm">{es.pages.trashEmpty}</p>
      ) : (
        <ul className={linedList}>
          {rows.slice(0, SHOWN).map((row) => (
            <li key={row.id} className={linedItem}>
              <RowText icon={row.icon} title={row.name} hint={row.hint} />
              <form action={row.action} className="ml-auto">
                <input type="hidden" name={row.field} value={row.id} />
                <input type="hidden" name="worldSlug" value={worldSlug} />
                <button
                  type="submit"
                  aria-label={`${es.pages.restore}: ${row.name}`}
                  className="btn btn-sm"
                >
                  {es.pages.restore}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/w/${worldSlug}/papelera`} className="btn btn-sm self-start max-md:min-h-11">
        {rows.length > SHOWN ? es.trash.openAll(rows.length) : es.settings.popup.openTrash}
      </Link>
    </>
  );
}
