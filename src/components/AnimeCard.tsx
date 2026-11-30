import { Check, Plus, Star } from "./OwnedIcons";
import { formatAiringRelative, getNextAiringAt } from "../domain/anime/airing";
import type { Anime } from "../domain/anime/types";
import { useAnimePanel } from "../app/providers/useAnimePanel";
import { useTracker } from "../app/providers/useTracker";
import { useAuthPrompt } from "../app/providers/useAuthPrompt";
import { ImageWithFallback } from "./ImageWithFallback";

export function AnimeCard({ anime, quickAdd = true }: { anime: Anime; quickAdd?: boolean }) {
  const { openAnime } = useAnimePanel();
  const { addAnime, canManage, getTracked } = useTracker();
  const { requestSignIn } = useAuthPrompt();
  const tracked = getTracked(anime.id);
  const now = new Date();
  const nextAiring = getNextAiringAt(anime, now);

  return (
    <article className="anime-card">
      <button
        className="anime-card__poster-button"
        onClick={() => openAnime(anime)}
        aria-label={`View ${anime.title}`}
      >
        <ImageWithFallback
          className="anime-card__poster"
          src={anime.imageUrl}
          fallbackSrc={anime.largeImageUrl}
          loading="lazy"
        />
      </button>
      <div className="anime-card__body">
        <div className="anime-card__topline">
          <span>{anime.type}</span>
          {anime.score && (
            <span className="score">
              <Star size={13} fill="currentColor" />
              {anime.score.toFixed(1)}
            </span>
          )}
        </div>
        <button
          className="anime-card__title"
          onClick={() => openAnime(anime)}
        >
          {anime.titleEnglish || anime.title}
        </button>
        <div className="anime-card__footer">
          <span>
            {nextAiring
              ? `Next ${formatAiringRelative(nextAiring, now)}`
              : anime.episodes
                ? `${anime.episodes} eps`
                : anime.status}
          </span>
          {quickAdd && <button
            className={`quick-add${tracked ? " is-added" : ""}`}
            onClick={() => {
              if (!canManage) {
                requestSignIn(
                  `Sign in to add ${anime.titleEnglish || anime.title} to your library.`
                );
                return;
              }
              addAnime(anime);
            }}
            disabled={Boolean(tracked)}
            aria-label={
              tracked
                ? `${anime.title} is in your library`
                : canManage
                  ? `Add ${anime.title}`
                  : "Sign in to add anime to your library"
            }
          >
            {tracked ? <Check size={16} /> : <Plus size={16} />}
          </button>}
        </div>
      </div>
    </article>
  );
}
