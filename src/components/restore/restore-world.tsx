"use client";

import { useEffect, useRef, useState } from "react";
import { esRestore as t } from "@/i18n/restore";
import { compressToWebp } from "@/lib/images/compress-to-webp";
import { MAX_ZIP_BYTES } from "@/lib/restore/limits";
import { type Backup, readBackup } from "@/lib/restore/read-backup";
import {
  expectedRows,
  type RestoreActions,
  RestoreFailed,
  runRestore,
} from "@/lib/restore/run-restore";
import type { PendingRestore, RestoreLimits } from "@/lib/restore/types";
import {
  advanceRestore,
  discardRestore,
  getMyRestore,
  restoreUploadUrls,
  sendRestoreRows,
  startRestore,
} from "@/server/actions/restore-world";
import { type RestoreStage, RestoreView } from "./restore-view";

const THUMB_SIDE = 480;

const actions: RestoreActions = {
  rows: (worldId, table, offset, rows) => {
    const form = new FormData();
    form.set("worldId", worldId);
    form.set("table", table);
    form.set("offset", String(offset));
    form.set("rows", rows);
    return sendRestoreRows(form);
  },
  uploadUrls: restoreUploadUrls,
  advance: advanceRestore,
};

async function put(url: string, content: Blob, signal: AbortSignal) {
  const response = await fetch(url, {
    method: "PUT",
    headers: { "content-type": content.type, "cache-control": "max-age=3600" },
    body: content,
    signal,
  });
  if (response.ok) return;
  // Un intento anterior llegó y la respuesta se perdió: ya está arriba
  if ((await response.text()).includes("already exists")) return;
  throw new Error(`HTTP ${response.status}`);
}

const thumb = (image: Blob) =>
  compressToWebp(new File([image], "image.webp", { type: image.type }), THUMB_SIDE, 0.8);

/** Restaurar un mundo desde su ZIP (T9): se revisa y se carga desde este navegador. */
export function RestoreWorld({
  limits,
  pending: initialPending,
}: {
  limits: RestoreLimits;
  pending: PendingRestore | null;
}) {
  const [stage, setStage] = useState<RestoreStage>({ kind: "choose" });
  const [pending, setPending] = useState(initialPending);
  const [message, setMessage] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const zip = useRef<Uint8Array | null>(null);
  const controller = useRef<AbortController | null>(null);
  const running = stage.kind === "running";

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  function reset(text: string | null = null) {
    zip.current = null;
    setMessage(text);
    setStage({ kind: "choose" });
  }

  async function open(file: File) {
    if (file.size > MAX_ZIP_BYTES) return reset(t.problems.tooBig);
    setMessage(null);
    setStage({ kind: "reading" });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const read = await readBackup(bytes, limits.schema, limits.schemaVersion);
      if (!read.ok) return reset(t.problems[read.problem]);
      if (pending && pending.source !== read.backup.source) return reset(t.problems.otherZip);
      zip.current = bytes;
      setStage({ kind: "summary", backup: read.backup });
    } catch (error) {
      console.error(error);
      reset(t.problems.unreadable);
    }
  }

  async function start(backup: Backup) {
    const bytes = zip.current;
    if (!bytes) return reset();
    const abort = new AbortController();
    controller.current = abort;
    setMessage(null);
    setStage({ kind: "running", progress: null });
    const name = pending?.name ?? t.newName(backup.name);
    let world: { worldId: string; loaded: Record<string, number>; step: number } | null = pending;
    try {
      if (!world) {
        const started = await startRestore({
          name,
          source: backup.source,
          expected: expectedRows(backup),
        });
        if (!started.ok) throw new RestoreFailed(started.error);
        world = { worldId: started.worldId, loaded: {}, step: 0 };
      }
      const { slug, report } = await runRestore({
        backup,
        zip: bytes,
        world,
        signal: abort.signal,
        onProgress: (progress) => {
          if (!abort.signal.aborted) setStage({ kind: "running", progress });
        },
        actions,
        put,
        thumb,
      });
      zip.current = null;
      setPending(null);
      setStage({ kind: "done", name, slug, report, backup });
    } catch (error) {
      const cancelled = abort.signal.aborted;
      if (!cancelled) console.error(error);
      // Por dónde quedó lo dice la base: así «Seguir» no repite nada
      const left = await getMyRestore().catch(() => undefined);
      // Había una y ya no está: terminó, y lo que se perdió fue la respuesta
      if (world && left === null) {
        setPending(null);
        return reset(t.errors.lost);
      }
      setPending(left ?? pending);
      setMessage(
        cancelled
          ? t.pending.stopped
          : t.errors[error instanceof RestoreFailed ? error.reason : "generic"],
      );
      setStage({ kind: "summary", backup });
    } finally {
      controller.current = null;
    }
  }

  async function discard() {
    setDiscarding(true);
    const result = await discardRestore().catch(() => ({ ok: false }) as const);
    setDiscarding(false);
    if (!result.ok) return setMessage(t.errors.generic);
    setPending(null);
    reset();
  }

  return (
    <RestoreView
      stage={stage}
      pending={pending}
      usedBytes={limits.usedBytes}
      totalBytes={limits.totalBytes}
      own={limits.own}
      message={message}
      discarding={discarding}
      onFile={(file) => void open(file)}
      onStart={() => {
        if (stage.kind === "summary") void start(stage.backup);
      }}
      onCancel={() => controller.current?.abort()}
      onReset={() => reset()}
      onDiscard={() => void discard()}
    />
  );
}
