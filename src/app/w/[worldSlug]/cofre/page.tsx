import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChestScreen } from "@/components/loot/chest-screen";
import { es } from "@/i18n/es";
import { esLoot } from "@/i18n/loot";
import { getChestParty } from "@/server/queries/loot";
import { getViewAs } from "@/server/queries/view-as";
import { getWorldContext } from "@/server/queries/worlds";

export const metadata: Metadata = { title: `${esLoot.title} — ${es.app.name}` };

// El cofre: solo del GM (y no en «Ver como…»). Para cualquier otra persona es una página que no existe.
export default function ChestPage(props: PageProps<"/w/[worldSlug]/cofre">) {
  return (
    <Suspense fallback={<p className="text-wiki-muted">{es.panel.loading}</p>}>
      <ChestContent params={props.params} />
    </Suspense>
  );
}

async function ChestContent({ params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const world = await getWorldContext(worldSlug);
  if (!world || world.myRole !== "gm" || (await getViewAs(world))) notFound();
  return <ChestScreen party={await getChestParty(world)} />;
}
