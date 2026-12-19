import { EyeIcon } from "@/components/icons/eye";
import { es } from "@/i18n/es";
import { setViewAs } from "@/server/actions/view-as";

// Aviso mientras el GM "ve como" un personaje: así no se le olvida que lo tiene puesto.
export function ViewAsBanner({ worldId, label }: { worldId: string; label: string }) {
  return (
    <div
      role="status"
      className="bg-wiki-panel flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-[var(--vis-custom)] px-3 py-2 text-sm md:rounded-r-[var(--wiki-radius-panel)]"
    >
      <EyeIcon size={16} className="shrink-0 text-[var(--vis-custom)]" />
      <p className="flex-1">
        {es.viewAs.banner} <strong>{label}</strong>. {es.viewAs.bannerHint}
      </p>
      <form action={setViewAs}>
        <input type="hidden" name="worldId" value={worldId} />
        <input type="hidden" name="participationId" value="" />
        <button type="submit" className="text-wiki-link text-xs font-bold hover:underline">
          {es.viewAs.exit}
        </button>
      </form>
    </div>
  );
}
