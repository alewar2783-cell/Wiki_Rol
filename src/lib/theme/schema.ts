import { z } from "zod";
import { isFontId } from "./fonts";

// El modelo de un tema (THEME-01..04): 14 colores, dos fuentes, la forma de los paneles y un fondo. Nada es texto libre:
// todo se valida contra estos esquemas antes de guardarse y otra vez antes de escribirse en el CSS (css.ts).

export const COLOR_KEYS = [
  "bg",
  "canvas",
  "panel_bg",
  "panel_border",
  "panel_header_bg",
  "panel_header_fg",
  "text",
  "text_muted",
  "link",
  "link_missing",
  "accent",
  "success",
  "warning",
  "danger",
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
export type ThemeColors = Record<ColorKey, string>;

export const HEX_COLOR = /^#[0-9a-f]{6}$/i;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ThemeFonts = { display: string; body: string };
export type ThemeShape = {
  radius: number;
  borderWidth: number;
  shadow: "none" | "soft" | "strong";
};
export type ThemeBackground = {
  assetId: string | null;
  fit: "cover" | "repeat" | "center";
  veil: number;
  fixed: boolean;
};
export type Theme = {
  colors: ThemeColors;
  fonts: ThemeFonts;
  shape: ThemeShape;
  background: ThemeBackground;
};
export type ThemeGroup = keyof Theme;
/** Lo que una campaña cambia respecto del mundo: cada grupo con solo las claves que toca. */
export type ThemeDiff = {
  colors?: Partial<ThemeColors>;
  fonts?: Partial<ThemeFonts>;
  shape?: Partial<ThemeShape>;
  background?: Partial<ThemeBackground>;
};

const hex = z.string().regex(HEX_COLOR);
const font = z.string().refine(isFontId);

const FIELDS = {
  colors: Object.fromEntries(COLOR_KEYS.map((key) => [key, hex])) as unknown as Record<
    ColorKey,
    z.ZodType
  >,
  fonts: { display: font, body: font } as Record<string, z.ZodType>,
  shape: {
    radius: z.number().int().min(0).max(24),
    borderWidth: z.number().int().min(0).max(4),
    shadow: z.enum(["none", "soft", "strong"]),
  } as Record<string, z.ZodType>,
  background: {
    assetId: z.string().regex(UUID).nullable(),
    fit: z.enum(["cover", "repeat", "center"]),
    veil: z.number().int().min(0).max(100),
    fixed: z.boolean(),
  } as Record<string, z.ZodType>,
} as const;

export const themeSchema = z.strictObject({
  colors: z.strictObject(FIELDS.colors),
  fonts: z.strictObject(FIELDS.fonts),
  shape: z.strictObject(FIELDS.shape),
  background: z.strictObject(FIELDS.background),
});

export const themeDiffSchema = z.strictObject({
  colors: z.strictObject(FIELDS.colors).partial().optional(),
  fonts: z.strictObject(FIELDS.fonts).partial().optional(),
  shape: z.strictObject(FIELDS.shape).partial().optional(),
  background: z.strictObject(FIELDS.background).partial().optional(),
});

/** Un tema completo y válido, o null. */
export function parseTheme(raw: unknown): Theme | null {
  const parsed = themeSchema.safeParse(raw);
  return parsed.success ? (parsed.data as Theme) : null;
}

/** Del diferencial guardado se queda con lo válido; lo demás se descarta en vez de fallar. */
export function parseThemeDiff(raw: unknown): ThemeDiff {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, Record<string, unknown>> = {};
  for (const group of Object.keys(FIELDS) as ThemeGroup[]) {
    const source = (raw as Record<string, unknown>)[group];
    if (typeof source !== "object" || source === null || Array.isArray(source)) continue;
    const fields = FIELDS[group] as Record<string, z.ZodType>;
    const kept: Record<string, unknown> = {};
    for (const [key, schema] of Object.entries(fields)) {
      if (!Object.hasOwn(source, key)) continue;
      const value = (source as Record<string, unknown>)[key];
      if (schema.safeParse(value).success) kept[key] = value;
    }
    if (Object.keys(kept).length > 0) out[group] = kept;
  }
  return out as ThemeDiff;
}
