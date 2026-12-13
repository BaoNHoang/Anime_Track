import { useEffect, useState } from "react";
import { formatAiringDate, formatAiringRelative } from "../../domain/anime/airing";
import { selectNextAirings } from "../../domain/anime/nextAirings";
import type { Anime } from "../../domain/anime/types";
import { useAnimePanel } from "../../app/providers/useAnimePanel";
import { ImageWithFallback } from "../../components/ImageWithFallback";

function airingDisplayLimit() {
  if (typeof window === "undefined") return 5;
  if (window.innerWidth <= 580) return 10;
  if (window.innerWidth <= 900) return 6;
  const styles = getComputedStyle(document.documentElement);
  const headerHeight = parseFloat(styles.getPropertyValue("--topbar-height"));
  const rowHeight = parseFloat(styles.getPropertyValue("--airing-row-height"));
  const rowGap = parseFloat(styles.getPropertyValue("--airing-row-gap"));
  const availableHeight = window.innerHeight - headerHeight - 70;
  return Math.max(3, Math.min(12, Math.floor(availableHeight / (rowHeight + rowGap))));
}

export function AiringSchedule({
  items
}: {
  items: Anime[];
}) {
  const [now, setNow] = useState(() => new Date());
  const [limit, setLimit] = useState(airingDisplayLimit);
  const { openAnime } = useAnimePanel();

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60 * 1000);
    const refresh = () => setNow(new Date());
    const resize = () => setLimit(airingDisplayLimit());
    window.addEventListener("focus", refresh);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const upcoming = selectNextAirings(items, now, limit);

  if (!upcoming.length) {
    return (
      <p className="schedule-empty">
        Broadcast times are still being announced.
      </p>
    );
  }

  return (
    <div className="airing-next-list">
      {upcoming.map(({ anime, date }) => (
        <button
          className="airing-next-item"
          type="button"
          onClick={() => openAnime(anime)}
          key={anime.id}
        >
          <span className="airing-next-item__poster">
            <ImageWithFallback src={anime.imageUrl} fallbackSrc={anime.largeImageUrl} loading="lazy" />
          </span>
          <span className="airing-next-item__copy">
            <strong>{anime.titleEnglish || anime.title}</strong>
            <span>{formatAiringRelative(date, now)}</span>
            <time dateTime={date.toISOString()}>{formatAiringDate(date)}</time>
          </span>
        </button>
      ))}
    </div>
  );
}
