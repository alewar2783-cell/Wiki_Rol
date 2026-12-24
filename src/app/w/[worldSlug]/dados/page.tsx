import type { Metadata } from "next";
import { DiceStage } from "@/components/dice/dice-stage";
import { es } from "@/i18n/es";

export const metadata: Metadata = { title: `${es.nav.dice} — ${es.app.name}` };

// Los dados, en grande. Es la misma bandeja de la columna derecha (components/dice/dock.tsx), que la dibuja también acá: lo
// elegido, el resultado y el registro son los mismos en los dos lados.
export default function DicePage() {
  return <DiceStage />;
}
