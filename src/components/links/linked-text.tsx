"use client";

import Link from "next/link";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { RollText } from "@/components/dice/roll-text";
import { linkKey, type TextLinks, textLinkPieces } from "@/lib/links/text-links";
import { pageHref } from "@/lib/page-path";

// Las descripciones de habilidades y objetos son texto simple: acá sus [[enlaces]] se vuelven enlaces
// de verdad, con la misma vista previa que una mención.

const LinksContext = createContext<{ worldSlug: string; links: TextLinks }>({
  worldSlug: "",
  links: {},
});

export function TextLinksProvider({
  worldSlug,
  links,
  children,
}: {
  worldSlug: string;
  links: TextLinks;
  children: ReactNode;
}) {
  const value = useMemo(() => ({ worldSlug, links }), [worldSlug, links]);
  return <LinksContext value={value}>{children}</LinksContext>;
}

/** `rolls`: además, las tiradas del texto como botones. */
export function LinkedText({ text, rolls = false }: { text: string; rolls?: boolean }) {
  const { worldSlug, links } = useContext(LinksContext);
  return textLinkPieces(text).map((piece, index) => {
    if ("text" in piece) return rolls ? <RollText key={index} text={piece.text} /> : piece.text;
    const page = links[linkKey(piece.target)];
    if (!page) return piece.label;
    return (
      <Link
        key={index}
        href={pageHref(worldSlug, page.id, page.title)}
        data-mention-id={page.id}
        title={page.title}
        className="mention"
      >
        {piece.label}
      </Link>
    );
  });
}
