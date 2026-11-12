import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EditorScreen } from "@/components/image-editor/editor-screen";
import { es } from "@/i18n/es";
import { parseTarget, safeReturnPath, singleParam } from "@/lib/image-edit/targets";
import { UUID } from "@/lib/theme/schema";
import { loadImageEditor } from "@/server/queries/image-edit";

export const metadata: Metadata = { title: `${es.imageEditor.screen.title} — ${es.app.name}` };

// El editor de imágenes (F9a): `?para=bloque:<id>&pagina=<id>` | `mapa:<id>` | `capa:<id>` y `&volver=<ruta>`.
// Solo lo abre el GM del mundo: para cualquiera más, o si el destino no existe o ya apunta a otra imagen, es una
// página que no existe. Una imagen más grande que el tope avisa en vez de abrirse.
export default function ImageEditorPage(
  props: PageProps<"/w/[worldSlug]/imagen/[assetId]/editar">,
) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ImageEditorContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function ImageEditorContent({
  params,
  searchParams,
}: {
  params: Promise<{ worldSlug: string; assetId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ worldSlug, assetId }, query] = await Promise.all([params, searchParams]);
  if (!UUID.test(assetId)) notFound();
  // Next entrega `string | string[]`: un parámetro repetido no vale
  const target = parseTarget(singleParam(query.para), singleParam(query.pagina));
  if (!target) notFound();

  const result = await loadImageEditor(worldSlug, assetId, target);
  if (result.status === "not_found") notFound();
  const backHref = safeReturnPath(singleParam(query.volver), worldSlug);

  if (result.status === "too_big") {
    return (
      <div className="flex flex-col items-start gap-3">
        <h1 className="text-xl font-bold">{es.imageEditor.screen.title}</h1>
        <p role="alert" className="text-wiki-danger text-sm">
          {es.imageEditor.errors.tooBig}
        </p>
        <Link href={backHref} className="text-wiki-link text-sm hover:underline">
          {es.imageEditor.screen.back}
        </Link>
      </div>
    );
  }

  return <EditorScreen data={result.data} target={target} backHref={backHref} />;
}
