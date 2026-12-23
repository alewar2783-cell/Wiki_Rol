import { esNotionImport } from "@/i18n/notion-import";
import type { ReviewItem } from "./types";

// «Para revisar» en palabras comunes: una línea por motivo, con cuántas veces y de qué.

export type ReviewLine = { kind: string; text: string; details: string[] };

export function describeReview(
  items: ReviewItem[],
  overrides: Record<string, (n: number) => string> = {},
): ReviewLine[] {
  const groups = new Map<string, ReviewItem[]>();
  for (const item of items) groups.set(item.kind, [...(groups.get(item.kind) ?? []), item]);
  const lines: ReviewLine[] = [];
  for (const [kind, list] of groups) {
    const say = overrides[kind] ?? esNotionImport.review[kind];
    if (!say) continue;
    lines.push({
      kind,
      text: say(list.length),
      details: [...new Set(list.map((i) => i.detail).filter((d): d is string => Boolean(d)))].slice(
        0,
        8,
      ),
    });
  }
  return lines;
}

export const PHOTO_LIMIT = 300;

/** «12,4 MB», «830 KB». */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
