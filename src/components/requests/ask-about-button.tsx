"use client";

import { ChatTeardropTextIcon } from "@/components/icons/chat-teardrop-text";
import { es } from "@/i18n/es";

/** Lo escucha el formulario "Solicitar información" de la página (REQ-01b). */
export const ASK_ABOUT_EVENT = "wiki:ask-about";
export type AskAboutDetail = { blockId: string; snippet: string };

/** "Pedir más sobre esto" junto a un bloque que el jugador ve (F6.3). */
export function AskAboutButton({ blockId, snippet }: AskAboutDetail) {
  return (
    <button
      type="button"
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent<AskAboutDetail>(ASK_ABOUT_EVENT, { detail: { blockId, snippet } }),
        )
      }
      aria-label={es.requests.askAbout}
      title={es.requests.askAbout}
      className="text-wiki-muted hover:text-wiki-accent mt-1 shrink-0 focus:opacity-100 md:opacity-0 md:group-hover:opacity-100"
    >
      <ChatTeardropTextIcon size={14} />
    </button>
  );
}
