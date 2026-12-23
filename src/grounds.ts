import gloryData from "../data/glory.json";
import groundData from "../data/grounds.json";
import type { Id } from "./types";

interface Free { file: string; author: string; licence: string; source: string }
/** A photograph of the ground, for the clubs that have a good free one. */
export const GROUNDS = groundData as Record<Id, Free | undefined>;
/** A photograph from a club's glory days, by club and number of the story. `shows` says exactly what is in it. */
export const GLORY = gloryData as Record<string, (Free & { shows: string }) | undefined>;
