"use client";

import { useEffect } from "react";
import type { Card } from "@/lib/panels/cards";
import { useWorkspace } from "./workspace";

/** La página abierta dice cómo se llama: así la barra la nombra sin esperar al menú (T8). */
export function KnownCard({ href, title, id }: { href: string; title: string; id: string }) {
  const { know } = useWorkspace();
  useEffect(() => {
    know({ href, title, id, kind: "page" } satisfies Card);
  }, [know, href, title, id]);
  return null;
}
