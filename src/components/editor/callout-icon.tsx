import { LightbulbIcon } from "@/components/icons/lightbulb";

// Antes del rediseño todo aviso nacía con una bombilla emoji guardada en su contenido. Esa se dibuja como ícono;
// cualquier otra que traiga el bloque es contenido de quien lo escribió y se respeta.
const OLD_DEFAULT = "\u{1F4A1}";

export function CalloutIcon({ icon }: { icon: unknown }) {
  if (typeof icon === "string" && icon.trim() && icon !== OLD_DEFAULT) {
    return <span aria-hidden>{icon}</span>;
  }
  return <LightbulbIcon size={20} className="mt-0.5 shrink-0" />;
}
