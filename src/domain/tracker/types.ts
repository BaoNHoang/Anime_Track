import type { Anime } from "../anime/types.js";

export const MAX_TRACKER_NOTES_LENGTH = 2000;

export const TRACKING_STATUSES = [
  "watching",
  "completed",
  "on_hold",
  "dropped",
  "plan_to_watch"
] as const;

export type TrackingStatus = (typeof TRACKING_STATUSES)[number];

export const RELEASE_NOTIFICATION_MODES = [
  "every_episode",
  "dubbed_only",
  "off"
] as const;

export type ReleaseNotificationMode =
  (typeof RELEASE_NOTIFICATION_MODES)[number];

export function normalizeReleaseNotificationMode(value: unknown): ReleaseNotificationMode | undefined {
  if (value === "finale_only") return "off";
  return RELEASE_NOTIFICATION_MODES.find((mode) => mode === value);
}

export const RELEASE_NOTIFICATION_LABELS: Record<
  ReleaseNotificationMode,
  string
> = {
  every_episode: "Every episode",
  dubbed_only: "Dubbed releases only",
  off: "Off"
};

export interface EpisodeWatch {
  episode: number;
  watchedAt?: string;
}

export interface CompletedWatch {
  completedAt: string;
  progress: number;
  episodeHistory?: EpisodeWatch[];
}

export interface TrackedAnime {
  anime: Anime;
  status: TrackingStatus;
  progress: number;
  episodeHistory?: EpisodeWatch[];
  previousWatches?: CompletedWatch[];
  completedAt?: string;
  releaseNotificationMode?: ReleaseNotificationMode;
  userScore?: number;
  notes: string;
  customLists?: string[];
  addedAt: string;
  updatedAt: string;
}

export interface TrackerStats {
  total: number;
  watching: number;
  completed: number;
  episodesWatched: number;
  daysWatched: number;
  averageScore?: number;
}

export const STATUS_LABELS: Record<TrackingStatus, string> = {
  watching: "Watching",
  completed: "Completed",
  on_hold: "On hold",
  dropped: "Dropped",
  plan_to_watch: "Plan to watch"
};
