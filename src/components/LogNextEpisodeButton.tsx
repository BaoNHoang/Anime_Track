import { useTracker } from "../app/providers/useTracker";
import { nextEpisodeNumber } from "../domain/tracker/episodes";
import type { TrackedAnime } from "../domain/tracker/types";

export function LogNextEpisodeButton({
  item,
  className,
  onLog
}: {
  item: TrackedAnime;
  className: string;
  onLog?: () => void;
}) {
  const { setEpisodeWatched } = useTracker();
  const episode = item.status === "watching" ? nextEpisodeNumber(item) : undefined;
  if (episode === undefined) return null;

  return (
    <button
      className={className}
      type="button"
      aria-label={`Log next episode ${episode} for ${item.anime.titleEnglish || item.anime.title}`}
      onClick={() => {
        onLog?.();
        setEpisodeWatched(item.anime.id, episode, true, new Date().toISOString().slice(0, 10));
      }}
    >
      Log ep. {episode}
    </button>
  );
}
