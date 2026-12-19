import localFont from "next/font/local";
import {
  Alegreya,
  Almendra,
  Caveat,
  Cinzel,
  Cormorant_Garamond,
  Creepster,
  EB_Garamond,
  IM_Fell_English,
  Inter,
  JetBrains_Mono,
  Lora,
  MedievalSharp,
  Merriweather,
  Orbitron,
  Playfair_Display,
  Press_Start_2P,
  Rajdhani,
  Roboto_Slab,
  Source_Sans_3,
  Special_Elite,
  Uncial_Antiqua,
  VT323,
} from "next/font/google";

// Las letras de la app (DESIGN §2.3). Son las de todas las pantallas, así que se piden junto con la página. Next les arma
// un respaldo del sistema con las mismas medidas: mientras llegan, el texto ya ocupa su lugar y nada salta.
const alegreya = Alegreya({ subsets: ["latin"], display: "swap", variable: "--font-alegreya" });
const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-source-sans-3",
});
// Solo las cifras de Source Sans 3 (3 KB): van delante de Alegreya para que todo número salga con esa letra (ver fontVar).
// Sin respaldo propio: taparía también las letras de Alegreya.
const wikiNumeros = localFont({
  src: "./fuentes/wiki-numeros.woff2",
  weight: "200 900",
  display: "swap",
  variable: "--font-wiki-numeros",
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+30-39" }],
});
const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-jetbrains-mono",
});

// Las tipografías que un tema puede elegir (THEME-04; la lista es la de src/lib/theme/fonts.ts). Next las descarga al construir y las sirve desde la app: al navegar no se le pide nada
// a Google. Con `preload: false` el navegador solo baja las que un tema realmente usa.
// (Next exige que cada una se declare así, con opciones literales: no se pueden compartir ni armar en un arreglo.)
const cinzel = Cinzel({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-cinzel",
});
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-inter",
});
const lora = Lora({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-lora" });
const ebGaramond = EB_Garamond({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-eb-garamond",
});
const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-cormorant-garamond",
  weight: ["400", "600"],
});
const merriweather = Merriweather({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-merriweather",
});
const playfairDisplay = Playfair_Display({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-playfair-display",
});
const robotoSlab = Roboto_Slab({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-roboto-slab",
});
const medievalSharp = MedievalSharp({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-medievalsharp",
  weight: "400",
});
const uncialAntiqua = Uncial_Antiqua({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-uncial-antiqua",
  weight: "400",
});
const almendra = Almendra({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-almendra",
  weight: ["400", "700"],
});
const imFellEnglish = IM_Fell_English({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-im-fell-english",
  weight: "400",
});
const specialElite = Special_Elite({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-special-elite",
  weight: "400",
});
const orbitron = Orbitron({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-orbitron",
});
const rajdhani = Rajdhani({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-rajdhani",
  weight: ["400", "600"],
});
const caveat = Caveat({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-caveat",
});
const creepster = Creepster({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-creepster",
  weight: "400",
});
const pressStart2P = Press_Start_2P({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-press-start-2p",
  weight: "400",
});
const vt323 = VT323({
  subsets: ["latin"],
  display: "swap",
  preload: false,
  variable: "--font-vt323",
  weight: "400",
});

/** Las clases que definen todas las variables `--font-<id>`; van en el `<html>`. */
export const fontClassNames = [
  alegreya,
  sourceSans,
  wikiNumeros,
  jetbrainsMono,
  cinzel,
  inter,
  lora,
  ebGaramond,
  cormorantGaramond,
  merriweather,
  playfairDisplay,
  robotoSlab,
  medievalSharp,
  uncialAntiqua,
  almendra,
  imFellEnglish,
  specialElite,
  orbitron,
  rajdhani,
  caveat,
  creepster,
  pressStart2P,
  vt323,
]
  .map((font) => font.variable)
  .join(" ");
