import { z } from "zod";
import type { Modifier } from "./roll-input";

/** Lo que se acepta como modificador de una tirada. */
export const modifierSchema: z.ZodType<Modifier> = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("+"),
    value: z.number().int().min(-1000).max(1000),
    label: z.string().trim().max(60).optional(),
  }),
  z.object({
    op: z.literal("*"),
    value: z.number().int().min(2).max(10),
    label: z.string().trim().max(60).optional(),
  }),
  z.object({ op: z.literal("adv"), value: z.number().int().min(1).max(10) }),
  z.object({ op: z.literal("dis"), value: z.number().int().min(1).max(10) }),
]);
