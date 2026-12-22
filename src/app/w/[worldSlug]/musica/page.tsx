import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MusicScreen } from "@/components/music/music-screen";
import { es } from "@/i18n/es";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${es.music.title} — ${es.app.name}` };

// La música de la partida: solo del GM (y no en «Ver como…»). Para cualquier otra persona es una página que no existe.
export default function MusicPage(props: PageProps<"/w/[worldSlug]/musica">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <MusicContent params={props.params} />
    </Suspense>
  );
}

async function MusicContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) notFound();
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold">{es.music.title}</h1>
      <MusicScreen />
    </div>
  );
}
