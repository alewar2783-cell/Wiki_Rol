import { es } from "@/i18n/es";
import { parseDoc, type EditorDoc } from "@/lib/image-edit/schema";
import type { AppliedImage } from "@/lib/image-edit/pending";
import type { EditTarget } from "@/lib/image-edit/targets";
import type { EditorData } from "@/server/queries/image-edit";

// F9a: los pasos de «Aplicar» y «Volver a la original», sin red ni navegador. Todo lo que toca el mundo de
// fuera (dibujar, pedir permiso, subir, registrar, navegar) llega inyectado en `deps`: así el ORDEN de los
// pasos y qué pasa cuando uno falla se prueban con Vitest. `use-image-apply.ts` conecta las piezas reales.

const errors = es.imageEditor.errors;

type Failure = { ok: false; error: string };
export type StepResult = { ok: true } | Failure;
const failure = (error: string): Failure => ({ ok: false, error });

/** Tipo con el que se registra el archivo nuevo: un bloque guarda una imagen; un mapa o una capa, un mapa. */
export function kindForTarget(target: EditTarget): "image" | "map" {
  return target.kind === "bloque" ? "image" : "map";
}

/** El cuerpo de `applyImageEdit`. */
export type ApplyInput = {
  worldId: string;
  target: EditTarget;
  currentAssetId: string;
  newAssetId: string;
  sourceAssetId: string;
  width: number;
  height: number;
  annotations: unknown;
  filters: unknown;
};

type Size = { width: number; height: number };
/** Lo que se necesita saber de `parseDoc` (el motivo es un campo aditivo: puede no venir). */
type ParseDoc = (
  doc: EditorDoc,
  size: Size,
) => { ok: true; doc: EditorDoc } | { ok: false; reason?: "too_large" | "invalid" };

/**
 * Valida el documento (recorta coordenadas, descarta lo que el servidor rechazaría). Si falla da el mensaje:
 * uno propio si es demasiado grande para guardarlo, el genérico en cualquier otro caso.
 */
export function checkDoc(
  doc: EditorDoc,
  size: Size,
  parse: ParseDoc = parseDoc,
): { ok: true; doc: EditorDoc } | Failure {
  const parsed = parse(doc, size);
  if (parsed.ok) return { ok: true, doc: parsed.doc };
  return failure(
    "reason" in parsed && parsed.reason === "too_large" ? errors.docTooLarge : errors.invalid,
  );
}

/**
 * Arma el cuerpo de `applyImageEdit`. El documento pasa otra vez por `parseDoc` (recorta las coordenadas a la
 * imagen y descarta lo que el servidor rechazaría): `null` si algo es inválido, y entonces no se manda nada.
 */
export function buildApplyInput(
  data: EditorData,
  doc: EditorDoc,
  newAssetId: string,
  size: { width: number; height: number },
  target: EditTarget,
): ApplyInput | null {
  const checked = checkDoc(doc, size);
  if (!checked.ok) return null;
  const parsed = { doc: checked.doc };
  return {
    worldId: data.worldId,
    target,
    currentAssetId: data.currentAssetId,
    newAssetId,
    sourceAssetId: data.sourceAssetId,
    width: size.width,
    height: size.height,
    annotations: parsed.doc.annotations,
    filters: parsed.doc.filters,
  };
}

type UploadTicket =
  | { error: string }
  | {
      error: null;
      assetId: string;
      path: string;
      token: string;
      thumb: { path: string; token: string } | null;
    };

export type ApplyDeps = {
  /** Dibuja y codifica la imagen y su miniatura. `ok: false` si pesa más de lo permitido. */
  exportImages: () => Promise<{ ok: true; image: Blob; thumb: Blob } | { ok: false }>;
  requestUpload: (input: {
    worldId: string;
    size: number;
    thumbSize: number | null;
  }) => Promise<UploadTicket>;
  /** Sube un archivo a Storage; `false` si no se pudo. */
  upload: (path: string, token: string, blob: Blob) => Promise<boolean>;
  confirm: (input: {
    worldId: string;
    assetId: string;
    width: number;
    height: number;
    withThumb: boolean;
    kind: "image" | "map";
  }) => Promise<{ error: string } | { error: null; assetId: string }>;
  applyEdit: (input: ApplyInput) => Promise<StepResult>;
  /** URLs y medidas de una imagen para mostrarla (`null` si no se puede pedir). */
  getImageInfo: (assetId: string) => Promise<Omit<AppliedImage, "assetId" | "fromAssetId"> | null>;
  /** Avisa a la pantalla de la página (que sigue montada y oculta) de que el bloque tiene imagen nueva. */
  publish: (blockId: string, info: AppliedImage) => void;
  navigate: (href: string) => void;
};

type Guarded<T> = { threw: Failure } | { threw?: undefined; value: T };

/** Ejecuta un paso: si lanza, el resultado es un fallo con el mensaje dado (el escenario y los cambios no se tocan). */
async function guarded<T>(run: () => Promise<T>, onThrow: string): Promise<Guarded<T>> {
  try {
    return { value: await run() };
  } catch {
    return { threw: failure(onThrow) };
  }
}

/** Pide las URLs de una imagen; un fallo (o un `null`) se reintenta una vez. */
async function fetchInfo(
  assetId: string,
  getImageInfo: ApplyDeps["getImageInfo"],
): Promise<Awaited<ReturnType<ApplyDeps["getImageInfo"]>>> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const info = await getImageInfo(assetId);
      if (info) return info;
    } catch {
      // se reintenta; si no hay manera, se publica solo el puntero
    }
  }
  return null;
}

/**
 * Avisa a la pantalla de la página (que sigue montada) de que el bloque pasó de `fromAssetId` a `assetId`.
 * El puntero SIEMPRE se publica, aunque no se puedan pedir las URLs: el servidor ya cambió y, si la página se
 * queda con la imagen vieja, su siguiente autoguardado la devolvería al servidor. Un fallo aquí no es un fallo
 * de «Aplicar».
 */
async function publishBlock(
  target: EditTarget,
  assetId: string,
  fromAssetId: string,
  deps: Pick<ApplyDeps, "getImageInfo" | "publish">,
): Promise<void> {
  if (target.kind !== "bloque") return;
  const info = await fetchInfo(assetId, deps.getImageInfo);
  deps.publish(target.id, { assetId, fromAssetId, ...(info ?? {}) });
}

/**
 * «Aplicar»: exportar → pedir permiso de subida → subir imagen y miniatura → registrar el archivo →
 * `applyImageEdit` → (bloque) avisar a la página → navegar. El primer fallo corta y devuelve el error;
 * hasta `applyEdit` no cambia nada del mundo (si falla después de registrar, el archivo queda sin usar).
 */
export async function runApply(
  args: {
    data: EditorData;
    doc: EditorDoc;
    target: EditTarget;
    backHref: string;
    parse?: ParseDoc;
  },
  deps: ApplyDeps,
): Promise<StepResult> {
  const { data, doc, target, backHref, parse } = args;
  const size = { width: data.width, height: data.height };

  // Se valida antes de gastar tiempo y red: un documento inválido (o demasiado grande) nunca sube nada.
  const checked = checkDoc(doc, size, parse);
  if (!checked.ok) return checked;

  const exportedStep = await guarded(() => deps.exportImages(), errors.exportFailed);
  if (exportedStep.threw) return exportedStep.threw;
  const exported = exportedStep.value;
  if (!exported.ok) return failure(errors.exportTooBig);
  const { image, thumb } = exported;

  const ticketStep = await guarded(
    () => deps.requestUpload({ worldId: data.worldId, size: image.size, thumbSize: thumb.size }),
    errors.uploadFailed,
  );
  if (ticketStep.threw) return ticketStep.threw;
  const ticket = ticketStep.value;
  if (ticket.error !== null) return failure(ticket.error);
  if (!ticket.thumb) return failure(errors.uploadFailed);
  const thumbTicket = ticket.thumb;

  const sentStep = await guarded(async () => {
    const okImage = await deps.upload(ticket.path, ticket.token, image);
    if (!okImage) return false;
    return deps.upload(thumbTicket.path, thumbTicket.token, thumb);
  }, errors.uploadFailed);
  if (sentStep.threw) return sentStep.threw;
  if (!sentStep.value) return failure(errors.uploadFailed);

  const confirmedStep = await guarded(
    () =>
      deps.confirm({
        worldId: data.worldId,
        assetId: ticket.assetId,
        width: size.width,
        height: size.height,
        withThumb: true,
        kind: kindForTarget(target),
      }),
    errors.uploadFailed,
  );
  if (confirmedStep.threw) return confirmedStep.threw;
  const confirmed = confirmedStep.value;
  if (confirmed.error !== null) return failure(confirmed.error);

  const input = buildApplyInput(data, doc, confirmed.assetId, size, target);
  if (!input) return failure(errors.invalid);
  const appliedStep = await guarded(() => deps.applyEdit(input), errors.generic);
  if (appliedStep.threw) return appliedStep.threw;
  if (!appliedStep.value.ok) return appliedStep.value;

  await publishBlock(target, confirmed.assetId, data.currentAssetId, deps);
  deps.navigate(backHref);
  return { ok: true };
}

export type RevertDeps = {
  revert: (input: {
    worldId: string;
    target: EditTarget;
    currentAssetId: string;
  }) => Promise<StepResult>;
  getImageInfo: ApplyDeps["getImageInfo"];
  publish: ApplyDeps["publish"];
  navigate: ApplyDeps["navigate"];
};

/** «Volver a la original»: `revertImageEdit` → (bloque) avisar a la página con la original → navegar. */
export async function runRevert(
  args: { data: EditorData; target: EditTarget; backHref: string },
  deps: RevertDeps,
): Promise<StepResult> {
  const { data, target, backHref } = args;
  const revertedStep = await guarded(
    () => deps.revert({ worldId: data.worldId, target, currentAssetId: data.currentAssetId }),
    errors.generic,
  );
  if (revertedStep.threw) return revertedStep.threw;
  if (!revertedStep.value.ok) return revertedStep.value;
  await publishBlock(target, data.sourceAssetId, data.currentAssetId, deps);
  deps.navigate(backHref);
  return { ok: true };
}
