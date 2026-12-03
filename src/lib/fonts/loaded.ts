import {
  Anton,
  Archivo_Black,
  Bebas_Neue,
  Graduate,
  Inter,
  Oswald,
  Permanent_Marker,
  Playfair_Display,
  Space_Mono,
  UnifrakturMaguntia,
} from "next/font/google";

import type { FontId } from "@/lib/types";
import { getFont } from "./registry";

/**
 * The library fonts, self-hosted through next/font. Each exposes a CSS
 * variable (`--font-<id>`, set on <body> by the root layout) for the canvas,
 * and its generated family name for canvas text measurement and for exports,
 * which embed the very same font files (see embedFonts.ts).
 *
 * Only Inter is preloaded; the rest load on first use / idle warm-up.
 */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const bebasNeue = Bebas_Neue({ subsets: ["latin"], weight: "400", variable: "--font-bebas-neue", preload: false });
const anton = Anton({ subsets: ["latin"], weight: "400", variable: "--font-anton", preload: false });
const oswald = Oswald({ subsets: ["latin"], variable: "--font-oswald", preload: false });
const graduate = Graduate({ subsets: ["latin"], weight: "400", variable: "--font-graduate", preload: false });
const archivoBlack = Archivo_Black({ subsets: ["latin"], weight: "400", variable: "--font-archivo-black", preload: false });
const permanentMarker = Permanent_Marker({ subsets: ["latin"], weight: "400", variable: "--font-permanent-marker", preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", preload: false });
const spaceMono = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-space-mono", preload: false });
const blackletter = UnifrakturMaguntia({ subsets: ["latin"], weight: "400", variable: "--font-blackletter", preload: false });

const LOADED: Record<FontId, { variable: string; style: { fontFamily: string } }> = {
  inter,
  "bebas-neue": bebasNeue,
  anton,
  oswald,
  graduate,
  "archivo-black": archivoBlack,
  "permanent-marker": permanentMarker,
  playfair,
  "space-mono": spaceMono,
  blackletter,
};

/** Class names that define every `--font-<id>` variable (for <body>). */
export const fontVariableClasses = Object.values(LOADED)
  .map((f) => f.variable)
  .join(" ");

/** CSS font-family value for a library font, e.g. for inline styles. */
export function fontStack(id: FontId | undefined): string {
  const font = getFont(id);
  return `${LOADED[font.id].style.fontFamily}, ${font.fallback}`;
}

/** next/font's generated family names (primary + its metric fallback). */
export function generatedFamilies(id: FontId | undefined): string[] {
  return LOADED[getFont(id).id].style.fontFamily
    .split(",")
    .map((f) => f.trim().replace(/^['"]|['"]$/g, ""));
}
