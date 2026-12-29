"use client";

import { useOpenAssistant } from "@/components/assistant/use-open-assistant";
import { BrainIcon } from "@/components/icons/brain";
import { CheckIcon } from "@/components/icons/check";
import { CopyIcon } from "@/components/icons/copy";
import { DownloadSimpleIcon } from "@/components/icons/download-simple";
import Link from "next/link";
import { useState } from "react";
import { es } from "@/i18n/es";
import { esSheetImport } from "@/i18n/sheet-import";

// «Trabajar con mi IA»: baja o copia el archivo de la ficha (ya armado en el servidor, solo para el
// dueño). Botones grandes: se usa mucho desde el celular.
export function AiPanel({ file, importHref }: { file: string; importHref: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const openAssistant = useOpenAssistant();

  function download() {
    const blob = new Blob([file], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = es.sheetAi.fileName;
    // En el celular, soltar la dirección enseguida puede cancelar la descarga
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(file);
      setState("copied");
      setTimeout(() => setState("idle"), 2500);
    } catch {
      // Sin permiso o sin HTTPS el portapapeles falla: queda la descarga
      setState("failed");
      setTimeout(() => setState("idle"), 5000);
    }
  }

  const button =
    "border-wiki-border rounded-wiki hover:bg-wiki-hover flex min-h-11 flex-1 items-center justify-center gap-2 border px-3 text-sm pane-sm:flex-none";
  return (
    <section
      aria-labelledby="sheet-ai-title"
      className="border-wiki-border rounded-wiki flex flex-col gap-3 border p-3"
    >
      <h2 id="sheet-ai-title" className="text-sm font-semibold">
        {es.sheetAi.title}
      </h2>
      <button
        type="button"
        onClick={openAssistant}
        className="btn btn-primary self-start max-md:h-11"
      >
        <BrainIcon size={16} /> {es.sheetAi.ask}
      </button>
      <p className="text-wiki-muted text-sm">{es.sheetAi.intro}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={download} className={button}>
          <DownloadSimpleIcon size={16} aria-hidden /> {es.sheetAi.download}
        </button>
        <button type="button" onClick={copy} className={button}>
          {state === "copied" ? (
            <CheckIcon size={16} className="text-wiki-success" aria-hidden />
          ) : (
            <CopyIcon size={16} aria-hidden />
          )}{" "}
          {state === "copied" ? es.sheetAi.copied : es.sheetAi.copy}
        </button>
        <Link href={importHref} className={button}>
          {esSheetImport.link}
        </Link>
      </div>
      <p role="status" className="text-wiki-danger text-sm empty:hidden">
        {state === "failed" ? es.sheetAi.copyFailed : ""}
      </p>
    </section>
  );
}
