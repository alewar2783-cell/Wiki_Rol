import Link from "next/link";
import { notFound } from "next/navigation";
import { es } from "@/i18n/es";
import type { AddressMatch } from "@/server/queries/addresses";
import { OpenAddress } from "./open-address";

/**
 * Lo que abre una dirección linda: nada («no encontrada», también si está oculto: PERMISSIONS F-20), una sola cosa, o una
 * lista corta para elegir. La lista trae solo lo que ve quien pregunta.
 */
export function AddressResult({
  matches,
  hrefOf,
}: {
  matches: AddressMatch[];
  hrefOf: (match: AddressMatch) => string;
}) {
  const [first, second] = matches;
  if (!first) notFound();
  if (!second) return <OpenAddress href={hrefOf(first)} />;
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-3">
      <h1 className="font-display text-xl">{es.addresses.title}</h1>
      <p className="text-wiki-muted text-sm">{es.addresses.hint}</p>
      <ul className="flex flex-col gap-1">
        {matches.map((match) => (
          <li key={match.id}>
            <Link
              href={hrefOf(match)}
              className="border-wiki-border hover:bg-wiki-hover rounded-wiki flex min-h-11 flex-col justify-center border px-3 py-1.5"
            >
              <span className="font-semibold">{match.name}</span>
              {match.note && <span className="text-wiki-muted text-xs">{match.note}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
