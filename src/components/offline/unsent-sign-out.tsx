import { createRoot } from "react-dom/client";
import { SheetDialog } from "@/components/character-sheet/sheet-dialog";
import { offlineText } from "@/i18n/offline";
import { sendUnsent } from "@/lib/offline/send";
import { editChanges, listChanges, pendingChanges } from "@/lib/offline/sheet-changes";
import { dropUnsent, listUnsent } from "@/lib/offline/unsent";

// Al cerrar sesión con algo del diario o de la ficha sin enviar (T6b y T6c): se avisa que queda en este dispositivo, sin
// cifrar, y se puede borrar. Se carga solo si alguna vez se escribió sin conexión, por eso se dibuja aparte y no en el menú de la cuenta.

const t = offlineText.signOut;
/** Cuánto se espera un último intento de enviar antes de preguntar. */
const LAST_TRY_MS = 5_000;

type Choice = "keep" | "remove" | "stay";

const ask = (count: number) =>
  new Promise<Choice>((resolve) => {
    const place = document.body.appendChild(document.createElement("div"));
    const root = createRoot(place);
    const choose = (choice: Choice) => {
      root.unmount();
      place.remove();
      resolve(choice);
    };
    root.render(
      <SheetDialog title={t.title} onClose={() => choose("stay")}>
        <p className="font-bold">{t.left(count)}</p>
        <p className="text-wiki-muted text-sm">{t.explain}</p>
        <button type="button" className="btn btn-primary" onClick={() => choose("keep")}>
          {t.keep}
        </button>
        <button type="button" className="btn btn-danger" onClick={() => choose("remove")}>
          {t.remove}
        </button>
        <button type="button" className="btn" onClick={() => choose("stay")}>
          {t.stay}
        </button>
      </SheetDialog>,
    );
  });

/** ¿Se puede cerrar la sesión? False si prefirió quedarse. Solo cuenta lo de esta cuenta: de lo de otra no dice nada. */
export async function confirmSignOut(account: string): Promise<boolean> {
  if ((await listUnsent(account)).length > 0)
    await Promise.race([
      sendUnsent(account).catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, LAST_TRY_MS)),
    ]);
  const left = await listUnsent(account);
  const changes = pendingChanges(await listChanges(account));
  if (left.length + changes.length === 0) return true;
  const choice = await ask(left.length + changes.length);
  if (choice === "remove") {
    await dropUnsent(left.map((row) => row.id));
    await editChanges(account, () => []);
  }
  return choice !== "stay";
}
