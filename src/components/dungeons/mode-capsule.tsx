import { EyeIcon } from "@/components/icons/eye";
import { FilmSlateIcon } from "@/components/icons/film-slate";
import { PencilSimpleIcon } from "@/components/icons/pencil-simple";
import { capsuleButton, GmCapsule } from "@/components/shell/gm-capsule";
import { esDungeons } from "@/i18n/dungeons";

const t = esDungeons;

/** La cápsula de la mazmorra: mirar, editar el plano o dirigir la partida. Editar y Dirigir son excluyentes. */
export function ModeCapsule({
  editing,
  directing,
  onMode,
}: {
  editing: boolean;
  directing: boolean;
  onMode: (mode: "view" | "edit" | "direct") => void;
}) {
  return (
    <GmCapsule label={t.capsule} placement="overlay">
      <button
        type="button"
        data-view-toggle=""
        aria-pressed={!editing && !directing}
        onClick={() => onMode("view")}
        className={capsuleButton}
      >
        <EyeIcon size={16} aria-hidden /> {t.viewMode}
      </button>
      {/* Editar con el puntero no es para pantallas táctiles: el botón solo aparece desde `md` */}
      <button
        type="button"
        data-edit-toggle=""
        aria-pressed={editing}
        onClick={() => onMode(editing ? "view" : "edit")}
        className={`${capsuleButton} hidden! pane-md:inline-flex!`}
      >
        <PencilSimpleIcon size={16} aria-hidden /> {editing ? t.done : t.edit}
      </button>
      {/* Dirigir sí se ve en pantallas chicas: allá solo se mira el estado (las herramientas no se ofrecen) */}
      <button
        type="button"
        data-direct-toggle=""
        aria-pressed={directing}
        onClick={() => onMode(directing ? "view" : "direct")}
        className={capsuleButton}
      >
        <FilmSlateIcon size={16} aria-hidden /> {directing ? t.play.directDone : t.play.direct}
      </button>
    </GmCapsule>
  );
}
