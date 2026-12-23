import { pageHref } from "@/lib/page-path";
import { findPages } from "@/server/queries/addresses";
import { AddressResult } from "./address-result";

/** Lo que abre la dirección linda de una página. `scope` null: una página común a todo el mundo (/p/la-cueva). */
export async function PageAddress({
  worldSlug,
  scope,
  title,
}: {
  worldSlug: string;
  scope: string | null;
  title: string;
}) {
  const matches = await findPages(worldSlug, scope, title);
  return (
    <AddressResult matches={matches} hrefOf={(one) => pageHref(worldSlug, one.id, one.name)} />
  );
}
