import type { TrackedAnime } from "../tracker/types";
import { getNextAiringAt } from "./airing";

const DAY_MS = 24 * 60 * 60 * 1000;

export function isWatchCalendarCandidate({ anime, status }: TrackedAnime): boolean {
  return status !== "dropped" && status !== "completed" &&
    (anime.status === "Currently Airing" || anime.status === "Not yet aired");
}

export function watchCalendar(items: TrackedAnime[], start: Date, end: Date) {
  return items.flatMap((item) => {
    if (!isWatchCalendarCandidate(item)) return [];
    const events: { item: TrackedAnime; at: Date; premiere: boolean }[] = [];
    const premiere = item.anime.startDate ? new Date(item.anime.startDate) : undefined;
    const finalAirDate = Date.parse(item.anime.endDate ?? "");
    // Catalog dates can mark midnight on the final air day. Include that day.
    const cutoff = Number.isFinite(finalAirDate)
      ? Math.min(end.getTime(), finalAirDate + DAY_MS)
      : end.getTime();
    if (item.anime.status === "Not yet aired") {
      if (premiere && premiere >= start && premiere.getTime() < cutoff) events.push({ item, at: premiere, premiere: true });
      return events;
    }
    let cursor = new Date(Math.max(start.getTime() - 1, (premiere?.getTime() || 0) - 1));
    for (let index = 0; index < 6; index++) {
      const at = getNextAiringAt(item.anime, cursor);
      if (!at || at.getTime() >= cutoff) break;
      // Broadcast data describes weekly estimates, not confirmed episode releases.
      events.push({ item, at, premiere: false });
      cursor = new Date(at.getTime() + 1);
    }
    return events;
  }).sort((a, b) => a.at.getTime() - b.at.getTime());
}
