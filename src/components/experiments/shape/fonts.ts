import { Anton, B612, Barlow_Condensed, JetBrains_Mono } from "next/font/google";

// Not preloaded: only the readers who see each shape download its font
export const patchFont = JetBrains_Mono({ subsets: ["latin"], display: "swap", preload: false });
export const marketFont = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "700"], display: "swap", preload: false });
export const jerseyFont = Anton({ subsets: ["latin"], weight: "400", display: "swap", preload: false, variable: "--font-jersey" });
/** Drawn for the cockpit screens of Airbus. */
export const consoleFont = B612({ subsets: ["latin"], weight: ["400", "700"], display: "swap", preload: false });
