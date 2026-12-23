"use client";

import { useEffect } from "react";
import { useAddressTail, useRouter } from "@/components/panels/panel-context";
import { es } from "@/i18n/es";

/**
 * Una dirección linda ya resuelta: sigue en la dirección con código, con su consulta y su ancla. Así el router (y el panel,
 * si es uno lateral) trabaja siempre con el código: cambiar el nombre no lo deja en una dirección que ya no existe. La barra
 * vuelve a mostrar la linda al abrirse la pantalla (CanonicalPagePath).
 */
export function OpenAddress({ href }: { href: string }) {
  const router = useRouter();
  const tail = useAddressTail();
  useEffect(() => {
    router.replace(`${href}${tail()}`);
  }, [href, router, tail]);
  return <p className="text-wiki-muted">{es.panel.loading}</p>;
}
