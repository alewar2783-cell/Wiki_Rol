"use client";

import { useParams } from "next/navigation";
import { PageIconView } from "./page-icon-view";

// Lo mismo que PageIconView para los componentes de cliente que no reciben el slug del mundo (el selector de menciones,
// el editor de relaciones): lo toma de la ruta `/w/<slug>/…`, donde siempre viven. Fuera de una ruta de mundo, una
// imagen no se dibuja (no hay de dónde pedirla) y un emoji sí.
export function PageIconInWorld({
  icon,
  size,
}: {
  icon: string | null | undefined;
  size?: string;
}) {
  const params = useParams<{ worldSlug?: string }>();
  const worldSlug = params?.worldSlug ?? "";
  return <PageIconView icon={icon} worldSlug={worldSlug} {...(size ? { size } : {})} />;
}
