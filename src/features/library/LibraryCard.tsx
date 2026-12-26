import { useAnimePanel } from "../../app/providers/useAnimePanel";
import {
  STATUS_LABELS,
  type TrackedAnime
} from "../../domain/tracker/types";
import { ImageWithFallback } from "../../components/ImageWithFallback";
import { LogNextEpisodeButton } from "../../components/LogNextEpisodeButton";
import { displayUserScore, type ScoreScale } from "../../domain/tracker/score";

export function LibraryCard({
  item,
  scoreScale,
  onEditStart
}: {
  item: TrackedAnime;
  scoreScale: ScoreScale;
  onEditStart?: () => void;
}) {
  const { openAnime } = useAnimePanel();

  return (
    <article className={`library-card library-card--${item.status}`}>
      <button
        className="library-card__poster"
        onClick={() => {
          onEditStart?.();
          openAnime(item.anime);
        }}
        aria-label={`Open and edit ${item.anime.titleEnglish || item.anime.title}`}
      >
        <span className="library-card__visual">
          <ImageWithFallback src={item.anime.imageUrl} fallbackSrc={item.anime.largeImageUrl} loading="lazy" />
          <span
            className="library-card__status-dot"
            aria-label={STATUS_LABELS[item.status]}
            title={STATUS_LABELS[item.status]}
          />
          <span className="library-card__overlay">
            <strong>{item.anime.titleEnglish || item.anime.title}</strong>
            <span>
              {item.previousWatches?.length ? `Rewatch ${item.previousWatches.length} | ` : ""}
              {item.progress}
              {item.anime.episodes ? ` / ${item.anime.episodes}` : " episodes"}
              {item.userScore !== undefined ? `  |  ${displayUserScore(item.userScore, scoreScale)}/${scoreScale}` : ""}
            </span>
          </span>
        </span>
      </button>
      {item.status === "watching" && (
        <LogNextEpisodeButton
          item={item}
          className="button button--ghost button--compact library-card__log"
          onLog={onEditStart}
        />
      )}
    </article>
  );
}
