/**
 * Design tokens for the mobile app. Every value comes from design/tokens.json, the same file
 * that generates the web app's CSS (src/app/tokens.css), so both apps share one design system:
 * monochrome and high-contrast, Anton for big uppercase headings, Geist for everything else,
 * flat grey cards and a faint grid behind the page.
 */
import tokens from "@design/tokens.json";

type Scheme = keyof typeof tokens.color;
type RawColors = (typeof tokens.color)["light"];

/** "on-ink" → "onInk" */
type Camel<S extends string> = S extends `${infer A}-${infer B}` ? `${A}${Capitalize<Camel<B>>}` : S;
export type Colors = { [K in keyof RawColors as Camel<K & string>]: string };

function camelColors(raw: Record<string, string>): Colors {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) out[k.replace(/-(\w)/g, (_, c: string) => c.toUpperCase())] = v;
  return out as Colors;
}

export const palette: Record<Scheme, Colors> = {
  light: camelColors(tokens.color.light),
  dark: camelColors(tokens.color.dark),
};

export const fontSize = tokens.fontSize;
export const radius = tokens.radius;
export const gridSize = tokens.gridSize;

/** Spacing on the web's 4px scale (Tailwind p-1 = 4, p-4 = 16 …). */
export const spacing = {
  xs: tokens.space["1"],
  sm: tokens.space["2"],
  md: tokens.space["3"],
  lg: tokens.space["4"],
  xl: tokens.space["6"],
  xxl: tokens.space["8"],
} as const;

/**
 * Loaded font names (see src/theme/fonts.ts). On iOS and Android a custom font needs one
 * family per weight, so weights are picked by family, not fontWeight.
 */
export const fonts = {
  sans: "Geist_400Regular",
  sansMedium: "Geist_500Medium",
  sansSemiBold: "Geist_600SemiBold",
  sansBold: "Geist_700Bold",
  display: "Anton_400Regular",
  mono: "GeistMono_400Regular",
} as const;

const tracking = (size: number, em: number) => size * em;

/** Text styles, named after how the web app uses them. */
export const typography = {
  // Anton is tall: a line height under about 1.25 cuts the tops off its capitals on iPhone.
  /** Sign-in hero: font-display text-5xl uppercase tracking-wide */
  hero: { fontFamily: fonts.display, fontSize: fontSize["5xl"], lineHeight: fontSize["5xl"] * 1.35, letterSpacing: tracking(fontSize["5xl"], tokens.letterSpacing.wide), textTransform: "uppercase" },
  /** Page title: font-display text-3xl uppercase tracking-wide */
  display: { fontFamily: fonts.display, fontSize: fontSize["3xl"], lineHeight: fontSize["3xl"] * 1.35, letterSpacing: tracking(fontSize["3xl"], tokens.letterSpacing.wide), textTransform: "uppercase" },
  /** Section heading: font-display text-xl uppercase tracking-wide */
  heading: { fontFamily: fonts.display, fontSize: fontSize.xl, lineHeight: fontSize.xl * 1.25, letterSpacing: tracking(fontSize.xl, tokens.letterSpacing.wide), textTransform: "uppercase" },
  /** Names inside cards: font-medium */
  title: { fontFamily: fonts.sansSemiBold, fontSize: fontSize.base, lineHeight: 22 },
  /** Default text: text-sm */
  body: { fontFamily: fonts.sans, fontSize: fontSize.sm, lineHeight: 20 },
  /** Form labels: text-xs font-medium text-zinc-500 */
  label: { fontFamily: fonts.sansMedium, fontSize: fontSize.xs, lineHeight: 16 },
  /** Small print: text-xs */
  caption: { fontFamily: fonts.sans, fontSize: fontSize.xs, lineHeight: 16 },
  /** Tagline: text-xs font-medium uppercase tracking-[0.2em] */
  eyebrow: { fontFamily: fonts.sansMedium, fontSize: fontSize.xs, lineHeight: 16, letterSpacing: tracking(fontSize.xs, tokens.letterSpacing.widest), textTransform: "uppercase" },
  /** Buttons: text-sm font-medium */
  button: { fontFamily: fonts.sansMedium, fontSize: fontSize.sm, lineHeight: 20 },
  /** Numbers that line up: tabular figures */
  mono: { fontFamily: fonts.mono, fontSize: fontSize.sm, lineHeight: 20 },
} as const;

export type TextVariant = keyof typeof typography;

/** Window widths (dp) where the layout changes. Same as Tailwind's md and xl-ish breakpoints. */
export const breakpoints = { tablet: 768, desktop: 1100 } as const;
