import { useEffect, useState } from "react";
import { formatAiringDate, formatAiringRelative } from "../../domain/anime/airing";
import { selectNextAirings } from "../../domain/anime/nextAirings";
import type { Anime } from "../../domain/anime/types";
import { useAnimePanel } from "../../app/providers/useAnimePanel";
import { ImageWithFallback } from "../../components/ImageWithFallback";
import { Star } from "../../components/OwnedIcons";

export function AiringSchedule({
  items
}: {
  items: Anime[];
}) {
  const [now, setNow] = useState(() => new Date());
  const { openAnime } = useAnimePanel();

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60 * 1000);
    const refresh = () => setNow(new Date());
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const upcoming = selectNextAirings(items, now);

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
            <span className="airing-next-item__meta">
              <span>{formatAiringRelative(date, now)}</span>
              {anime.score ? (
                <span className="airing-next-item__score">
                  <Star size={12} fill="currentColor" aria-hidden="true" />
                  <span className="visually-hidden">Rating </span>
                  {anime.score.toFixed(1)}
                </span>
              ) : null}
            </span>
            <time dateTime={date.toISOString()}>{formatAiringDate(date)}</time>
          </span>
        </button>
      ))}
    </div>
  );
}
