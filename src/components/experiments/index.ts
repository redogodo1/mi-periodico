import type { ExperimentId } from "@/lib/experiments/catalog";
import type { ClientExperiment } from "./types";
import { bet } from "./Bet";
import { director } from "./Director";
import { gift } from "./Gift";
import { hijack } from "./Hijack";
import { mole } from "./Mole";
import { mutiny } from "./Mutiny";
import { obituaries } from "./Obituaries";
import { personality } from "./Personality";
import { shape } from "./Shape";

export const CLIENT_EXPERIMENTS: Record<ExperimentId, ClientExperiment> = {
  personality, shape, bet, obituaries, mutiny, mole, director, hijack, gift,
};
