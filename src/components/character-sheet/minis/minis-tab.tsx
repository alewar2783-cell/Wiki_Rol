import { es } from "@/i18n/es";
import { groupMinis, type MiniCard } from "@/lib/sheets/minis";
import type { WorldMini } from "@/lib/sheets/minis";
import type { SheetView } from "@/lib/sheets/variables";
import type { ImageInfo } from "@/server/queries/assets";
import { MiniCardView } from "./mini-card";
import { InvokeMini } from "./invoke-mini";
import { NewMiniForm } from "./new-mini-form";

// La pestaña «Mini-fichas» de un personaje: sus tarjetas (las de estrella primero), crear una nueva y, plegadas, las
// despedidas. Un compañero solo ve las vivas y lo público; no crea ni cambia nada.

export function MinisTab({
  worldSlug,
  sheet,
  cards,
  templates,
  images,
  errors,
  canEdit,
  onStar,
  onRestore,
  models = [],
}: {
  worldSlug: string;
  sheet: SheetView;
  cards: MiniCard[];
  /** Los moldes que el GM puede elegir; vacío para un jugador. */
  templates: { id: string; name: string }[];
  images: Record<string, ImageInfo>;
  errors: Record<string, string>;
  canEdit: boolean;
  onStar: (id: string, starred: boolean) => void;
  onRestore: (id: string) => void;
  /** Los modelos del catálogo que se pueden invocar para este personaje. */
  models?: WorldMini[];
}) {
  const { alive, dismissed } = groupMinis(cards);
  const view = (card: MiniCard) => (
    <MiniCardView
      key={card.id}
      worldSlug={worldSlug}
      card={card}
      image={(card.portraitAssetId && images[card.portraitAssetId]) || null}
      error={errors[card.id]}
      onStar={canEdit ? (starred) => onStar(card.id, starred) : null}
      onRestore={canEdit ? () => onRestore(card.id) : null}
    />
  );
  return (
    <div className="flex flex-col gap-4">
      {canEdit && sheet.participationId && (
        <NewMiniForm
          worldSlug={worldSlug}
          playthroughId={sheet.playthroughId}
          ownerParticipationId={sheet.participationId}
          templates={templates}
        />
      )}
      {canEdit && sheet.participationId && (
        <InvokeMini
          worldSlug={worldSlug}
          playthroughId={sheet.playthroughId}
          ownerParticipationId={sheet.participationId}
          models={models}
        />
      )}
      {alive.length === 0 && dismissed.length === 0 && (
        <p className="text-wiki-muted text-sm">{es.minis.tab.empty}</p>
      )}
      {alive.length > 0 && (
        <ul className="grid gap-2 pane-sm:grid-cols-2 pane-xl:grid-cols-3">{alive.map(view)}</ul>
      )}
      {dismissed.length > 0 && (
        <details>
          <summary className="text-wiki-muted cursor-pointer text-sm">
            {es.minis.tab.dismissed(dismissed.length)}
          </summary>
          <ul className="mt-2 grid gap-2 pane-sm:grid-cols-2 pane-xl:grid-cols-3">
            {dismissed.map(view)}
          </ul>
        </details>
      )}
    </div>
  );
}
