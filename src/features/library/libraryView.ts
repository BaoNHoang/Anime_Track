import { TRACKING_STATUSES, type TrackingStatus } from "../../domain/tracker/types";

export const LIBRARY_SORT_OPTIONS = [
  { value: "updated", label: "Recently updated" },
  { value: "added", label: "Recently added" },
  { value: "title", label: "Title A-Z" },
  { value: "score", label: "Highest score" },
  { value: "progress", label: "Most progress" }
] as const;

export const LIBRARY_MINIMUM_SCORES = [6, 7, 8, 9] as const;

type LibraryFilter = "all" | TrackingStatus;
type LibrarySort = (typeof LIBRARY_SORT_OPTIONS)[number]["value"];

export interface LibraryView {
  filter: LibraryFilter;
  query: string;
  type: string;
  genre: string;
  minimumScore: number;
  sort: LibrarySort;
  start: number;
}

export const DEFAULT_LIBRARY_VIEW: LibraryView = {
  filter: "all",
  query: "",
  type: "all",
  genre: "all",
  minimumScore: 0,
  sort: "updated",
  start: 0
};

export function libraryStatusFilter(value: unknown): LibraryFilter {
  return TRACKING_STATUSES.find((status) => status === value) ?? "all";
}

function storageKey(ownerId: string | undefined) {
  return ownerId ? `banime:library-view:v1:account:${ownerId}` : "banime:library-view:v1:local";
}

export const libraryViewRepository = {
  get(ownerId?: string): LibraryView {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey(ownerId)) ?? "null") as Partial<LibraryView> | null;
      if (!saved) return DEFAULT_LIBRARY_VIEW;
      const { filter, query, type, genre, minimumScore, sort, start } = saved;
      return {
        filter: libraryStatusFilter(filter),
        query: typeof query === "string" ? query : "",
        type: typeof type === "string" ? type : "all",
        genre: typeof genre === "string" ? genre : "all",
        minimumScore: LIBRARY_MINIMUM_SCORES.find((score) => score === minimumScore) ?? 0,
        sort: LIBRARY_SORT_OPTIONS.find((option) => option.value === sort)?.value ?? "updated",
        start: typeof start === "number" && Number.isSafeInteger(start) && start >= 0 ? start : 0
      };
    } catch {
      return DEFAULT_LIBRARY_VIEW;
    }
  },

  save(ownerId: string | undefined, view: LibraryView) {
    try {
      sessionStorage.setItem(storageKey(ownerId), JSON.stringify(view));
    } catch {
      // Navigation can continue if session storage is unavailable.
    }
  }
};
