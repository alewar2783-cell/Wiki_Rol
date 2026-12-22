"use client";

import { type ReactNode, useId, useState } from "react";
import { CopyLinkButton } from "@/components/worlds/copy-link-button";
import { es } from "@/i18n/es";

const t = es.invites;

/**
 * Un enlace de invitación es una llave: de entrada no se ve (alguien puede estar mirando la pantalla). Se copia sin
 * mostrarlo, o se muestra al pedirlo.
 */
export function InviteLink({
  url,
  name,
  children,
}: {
  url: string;
  /** Para quién es, para nombrar los botones. */
  name: string;
  /** «Anular», que cada enlace resuelve en su formulario. */
  children?: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <>
      <CopyLinkButton value={url} name={name} onBlocked={() => setShown(true)} />
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={id}
        aria-label={shown ? t.hideLink(name) : t.showLink(name)}
        onClick={() => setShown(!shown)}
        className="btn btn-sm btn-quiet"
      >
        {shown ? t.hide : t.show}
      </button>
      {children}
      {shown && (
        <code
          id={id}
          className="bg-wiki-bg rounded-wiki order-last basis-full px-2 py-1.5 text-xs break-all"
        >
          {url}
        </code>
      )}
    </>
  );
}
