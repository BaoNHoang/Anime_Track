import { useTracker } from "../app/providers/useTracker";
import { nextEpisodeNumber } from "../domain/tracker/episodes";
import type { TrackedAnime } from "../domain/tracker/types";
import { Plus } from "./OwnedIcons";

export function LogNextEpisodeButton({
  item,
  className,
  onLog,
  iconOnly = false
}: {
  item: TrackedAnime;
  className: string;
  onLog?: () => void;
  iconOnly?: boolean;
}) {
  const { setEpisodeWatched } = useTracker();
  const episode = item.status === "watching" ? nextEpisodeNumber(item) : undefined;
  if (episode === undefined) return null;
  const label = `Log next episode ${episode} for ${item.anime.titleEnglish || item.anime.title}`;

  return (
    <button
      className={className}
      type="button"
      aria-label={label}
      title={iconOnly ? label : undefined}
      onClick={() => {
        onLog?.();
        setEpisodeWatched(item.anime.id, episode, true, new Date().toISOString().slice(0, 10));
      }}
    >
      {iconOnly ? <Plus size={16} aria-hidden="true" /> : `Log ep. ${episode}`}
    </button>
  );
}
