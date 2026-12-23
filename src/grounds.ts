import groundData from "../data/grounds.json";
import type { Id } from "./types";

/** A photograph of the ground, for the clubs that have a good free one. */
export const GROUNDS = groundData as Record<Id, { file: string; author: string; licence: string; source: string } | undefined>;
