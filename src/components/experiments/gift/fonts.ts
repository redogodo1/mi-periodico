import { Caveat, Grenze_Gotisch } from "next/font/google";

// Not preloaded: the front page of every reader includes this module, and few are giving a present
export const mastheadFont = Grenze_Gotisch({ subsets: ["latin"], weight: "600", display: "swap", preload: false });
export const handFont = Caveat({ subsets: ["latin"], weight: "600", display: "swap", preload: false });
