"use client";

import { useRouter } from "@/components/panels/panel-context";
import { useEffect, useRef, useState } from "react";
import { es } from "@/i18n/es";
import { encodeWithinBudget } from "@/lib/image-edit/export";
import { useAppliedImages } from "@/lib/image-edit/pending";
import type { EditorDoc } from "@/lib/image-edit/schema";
import type { EditTarget } from "@/lib/image-edit/targets";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { applyImageEdit, getEditedImageInfo, revertImageEdit } from "@/server/actions/image-edit";
import { confirmMapImage, requestMapImageUpload } from "@/server/actions/map-images";
import type { EditorData } from "@/server/queries/image-edit";
import { runApply, runRevert, type StepResult } from "./apply-steps";
import type { Busy } from "./editor-screen-view";

// F9a: «Aplicar», «Descargar» y «Volver a la original» del editor. La lógica de los pasos vive en
// `apply-steps.ts` (probada con funciones falsas); aquí se conectan las piezas reales: el escenario de
// exportación, la subida directa a Storage (igual que `use-map-upload.ts`) y las acciones del servidor.

const BUCKET = "world-assets";
const MIME = "image/webp";
const ONE_YEAR_SECONDS = "31536000"; // una imagen nunca cambia: una nueva es un id nuevo

type Args = {
  data: EditorData;
  target: EditTarget;
  backHref: string;
  /** La original ya descargada; `null` mientras carga. */
  bitmap: ImageBitmap | null;
  /** El documento actual del editor. */
  doc: EditorDoc;
};

/**
 * Dibuja el documento fuera de pantalla a tamaño real y lo codifica. Konva toca `window`: el escenario de
 * exportación se importa aquí, dentro de la función y solo en el navegador. `ok: false` si pesa más de 30 MB.
 */
async function exportBlobs(
  { bitmap, doc, data }: { bitmap: ImageBitmap; doc: EditorDoc; data: EditorData },
  withThumb: boolean,
): Promise<{ ok: true; image: Blob; thumb: Blob | null } | { ok: false }> {
  const { renderToBlobs } = await import("./export-stage");
  const out = await renderToBlobs({ bitmap, doc, width: data.width, height: data.height });
  try {
    const main = await encodeWithinBudget((quality) => out.main(quality));
    if (!main.ok) return { ok: false };
    return { ok: true, image: main.blob, thumb: withThumb ? await out.thumb() : null };
  } finally {
    out.dispose();
  }
}

async function uploadFile(path: string, token: string, blob: Blob): Promise<boolean> {
  const sent = await (
    await getSupabaseBrowserClient()
  ).storage
    .from(BUCKET)
    .uploadToSignedUrl(path, token, blob, { contentType: MIME, cacheControl: ONE_YEAR_SECONDS });
  return !sent.error;
}

/** Baja el WebP al disco con un enlace temporal. */
function saveToDisk(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = es.imageEditor.screen.downloadName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function useImageApply({ data, target, backHref, bitmap, doc }: Args) {
  const router = useRouter();
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const running = useRef(false); // evita un segundo clic antes de que React pinte `busy`

  // Aplicar tarda (exportar, subir, registrar): si mientras tanto la persona se fue a otra pantalla, ni se la
  // arrastra de vuelta a la página ni se tocan estados de una pantalla que ya no está (Activity solo la oculta:
  // al volver a mostrarse el efecto vuelve a marcarla viva)
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const publish = useAppliedImages.getState().publish;
  const navigate = (href: string) => {
    if (alive.current) router.push(href);
  };

  /**
   * Ejecuta una operación en exclusiva. Si falla, el escenario y los cambios quedan intactos y se muestra el error.
   * Si sale bien y `leaves` es cierto (aplicar, volver a la original) se deja la pantalla ocupada: ya se está
   * navegando fuera (un `reset` del editor no borra el historial, así que esta pantalla no se reutiliza).
   */
  const run = async (
    kind: Exclude<Busy, null>,
    leaves: boolean,
    work: () => Promise<StepResult>,
  ) => {
    if (running.current) return;
    running.current = true;
    setBusy(kind);
    setError(null);
    let result: StepResult;
    try {
      result = await work();
    } catch {
      result = { ok: false, error: es.imageEditor.errors.generic };
    }
    if (!alive.current) {
      running.current = false;
      return;
    }
    if (result.ok && leaves) {
      setDone(true);
      return;
    }
    if (!result.ok) setError(result.error);
    setBusy(null);
    running.current = false;
  };

  const apply = () =>
    run("apply", true, async () => {
      if (!bitmap) return { ok: false, error: es.imageEditor.errors.loadFailed };
      return runApply(
        { data, doc, target, backHref },
        {
          exportImages: async () => {
            const out = await exportBlobs({ bitmap, doc, data }, true);
            return out.ok && out.thumb
              ? { ok: true, image: out.image, thumb: out.thumb }
              : { ok: false };
          },
          requestUpload: requestMapImageUpload,
          upload: uploadFile,
          confirm: confirmMapImage,
          applyEdit: applyImageEdit,
          getImageInfo: getEditedImageInfo,
          publish,
          navigate,
        },
      );
    });

  const download = () =>
    run("download", false, async () => {
      if (!bitmap) return { ok: false, error: es.imageEditor.errors.loadFailed };
      let out: Awaited<ReturnType<typeof exportBlobs>>;
      try {
        out = await exportBlobs({ bitmap, doc, data }, false);
      } catch {
        return { ok: false, error: es.imageEditor.errors.exportFailed };
      }
      if (!out.ok) return { ok: false, error: es.imageEditor.errors.exportTooBig };
      saveToDisk(out.image);
      return { ok: true };
    });

  const revert = () =>
    run("revert", true, () =>
      runRevert(
        { data, target, backHref },
        { revert: revertImageEdit, getImageInfo: getEditedImageInfo, publish, navigate },
      ),
    );

  return { apply, download, revert, busy, error, done };
}
