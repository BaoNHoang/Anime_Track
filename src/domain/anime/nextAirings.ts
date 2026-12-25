import { getNextAiringAt } from "./airing.js";
import type { Anime } from "./types.js";

export const AIRING_NEXT_LIMIT = 5;

export function selectNextAirings(items: Anime[], now: Date) {
  return items
    .map((anime) => ({ anime, date: getNextAiringAt(anime, now) }))
    .filter((entry): entry is { anime: Anime; date: Date } => Boolean(entry.date))
    .sort((left, right) =>
      (right.anime.score ?? 0) - (left.anime.score ?? 0) ||
      left.date.getTime() - right.date.getTime() ||
      left.anime.id - right.anime.id
    )
    .slice(0, AIRING_NEXT_LIMIT);
}
