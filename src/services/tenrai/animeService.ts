import type { Anime, AnimePage } from "../../domain/anime/types";
import { dedupeAnimeById } from "../../domain/anime/dedupe";
import { truncateExternalText } from "../../domain/security/validation";
import { tenraiGet } from "./client";
import type { TenraiRequestPriority } from "./requestQueue";
import type {
  TenraiItemResponse,
  TenraiListResponse,
  TenraiRelationResponse
} from "./dto";
import { mapTenraiAnime } from "./mapper";

const SHORT_LIST_CACHE_MS = 15 * 60 * 1000;
const POPULAR_LIST_CACHE_MS = 6 * 60 * 60 * 1000;

export const ANIME_DECADES = ["2020s", "2010s", "2000s", "1990s"] as const;
export type AnimeDecade = (typeof ANIME_DECADES)[number];

export type AnimeBrowsePreset =
  | "airing"
  | "upcoming"
  | "popular"
  | "classics"
  | "ghibli"
  | "family"
  | "movies"
  | "favorites"
  | "1990s"
  | "2000s"
  | "2010s"
  | "2020s";

const BROWSE_PRESETS: Record<AnimeBrowsePreset, Record<string, string>> = {
  airing: { status: "airing", order_by: "popularity", sort: "asc" },
  upcoming: { status: "upcoming", order_by: "popularity", sort: "asc" },
  popular: { order_by: "popularity", sort: "asc" },
  classics: {
    start_date: "1900-01-01",
    end_date: "1999-12-31",
    order_by: "score",
    sort: "desc"
  },
  ghibli: { producers: "21", order_by: "score", sort: "desc" },
  family: { rating: "g,pg", order_by: "popularity", sort: "asc" },
  movies: { type: "movie", order_by: "score", sort: "desc" },
  favorites: { order_by: "favorites", sort: "desc" },
  "1990s": {
    start_date: "1990-01-01",
    end_date: "1999-12-31",
    order_by: "score",
    sort: "desc"
  },
  "2000s": {
    start_date: "2000-01-01",
    end_date: "2009-12-31",
    order_by: "score",
    sort: "desc"
  },
  "2010s": {
    start_date: "2010-01-01",
    end_date: "2019-12-31",
    order_by: "score",
    sort: "desc"
  },
  "2020s": {
    start_date: "2020-01-01",
    end_date: "2029-12-31",
    order_by: "score",
    sort: "desc"
  }
};

export function getTopAnimeCacheMs(
  filter: "airing" | "upcoming" | "bypopularity"
) {
  return filter === "bypopularity"
    ? POPULAR_LIST_CACHE_MS
    : SHORT_LIST_CACHE_MS;
}

function mapPage(response: TenraiListResponse): AnimePage {
  return {
    items: dedupeAnimeById(response.data.slice(0, 100).map(mapTenraiAnime)),
    currentPage: response.pagination.current_page,
    hasNextPage: response.pagination.has_next_page,
    lastPage: response.pagination.last_visible_page
  };
}

export async function getCurrentSeason(
  signal?: AbortSignal
): Promise<AnimePage> {
  const response = await tenraiGet<TenraiListResponse>(
    "/seasons/now?limit=18&sfw=true",
    { signal, cacheMs: SHORT_LIST_CACHE_MS }
  );
  return mapPage(response);
}

export async function getTopAnime(
  filter: "airing" | "upcoming" | "bypopularity",
  page = 1,
  signal?: AbortSignal
): Promise<AnimePage> {
  const cacheMs = getTopAnimeCacheMs(filter);
  const response = await tenraiGet<TenraiListResponse>(
    `/top/anime?filter=${filter}&limit=24&page=${page}&sfw=true`,
    {
      signal,
      cacheMs,
      cacheStorage: "local"
    }
  );
  return mapPage(response);
}

export async function searchAnime(
  query: string,
  page = 1,
  signal?: AbortSignal
): Promise<AnimePage> {
  const params = new URLSearchParams({
    q: query,
    limit: "20",
    sfw: "true",
    order_by: "popularity",
    sort: "asc",
    page: String(page)
  });
  const response = await tenraiGet<TenraiListResponse>(
    `/anime?${params.toString()}`,
    {
      signal,
      cacheMs: 30 * 60 * 1000,
      cacheStorage: "local"
    }
  );
  return mapPage(response);
}

export async function browseAnime(
  preset: AnimeBrowsePreset,
  page = 1,
  signal?: AbortSignal
): Promise<AnimePage> {
  const params = new URLSearchParams({
    ...BROWSE_PRESETS[preset],
    limit: "24",
    sfw: "true",
    page: String(page)
  });
  const response = await tenraiGet<TenraiListResponse>(
    `/anime?${params.toString()}`,
    { signal, cacheMs: POPULAR_LIST_CACHE_MS, cacheStorage: "local" }
  );
  return mapPage(response);
}

export async function getTopDecadeAnime(
  decade: AnimeDecade,
  signal?: AbortSignal
): Promise<Anime[]> {
  const requests = [1, 2].map((page) => {
    const params = new URLSearchParams({
      ...BROWSE_PRESETS[decade],
      limit: "25",
      sfw: "true",
      page: String(page)
    });
    return tenraiGet<TenraiListResponse>(`/anime?${params}`, {
      signal,
      cacheMs: POPULAR_LIST_CACHE_MS,
      cacheStorage: "local"
    });
  });
  const pages = await Promise.all(requests);
  return dedupeAnimeById(pages.flatMap((page) => page.data.map(mapTenraiAnime))).slice(0, 50);
}

function fetchAnimeDetails(id: number, signal?: AbortSignal, priority?: TenraiRequestPriority) {
  return tenraiGet<TenraiItemResponse>(`/anime/${id}/full`, {
    signal,
    priority,
    cacheMs: 30 * 60 * 1000
  });
}

export async function getAnimeById(
  id: number,
  signal?: AbortSignal,
  priority?: TenraiRequestPriority
): Promise<Anime> {
  const response = await fetchAnimeDetails(id, signal, priority);
  return mapTenraiAnime(response.data);
}

export interface RelatedAnime {
  id: number;
  title: string;
  relationship: string;
}

function isAnimeRelationEntry(entry: TenraiRelationResponse["data"][number]["entry"][number]) {
  return typeof entry?.type === "string" && entry.type.toLowerCase() === "anime" &&
    Number.isInteger(entry.mal_id) && entry.mal_id > 0 && entry.mal_id <= 10_000_000;
}

export async function getAnimeDetails(id: number, signal?: AbortSignal) {
  const { data } = await fetchAnimeDetails(id, signal);
  const related = new Map<string, RelatedAnime>();
  for (const group of Array.isArray(data.relations) ? data.relations : []) {
    if (typeof group?.relation !== "string" || !Array.isArray(group.entry)) continue;
    const relationship = truncateExternalText(group.relation, 80).trim();
    if (!relationship) continue;
    for (const entry of group.entry) {
      if (!isAnimeRelationEntry(entry) || entry.mal_id === id || typeof entry.name !== "string") continue;
      const title = truncateExternalText(entry.name, 500).trim();
      if (title) related.set(`${relationship}:${entry.mal_id}`, { id: entry.mal_id, title, relationship });
    }
  }
  return { anime: mapTenraiAnime(data), related: [...related.values()] };
}

export async function getAnimeSequels(
  id: number,
  signal?: AbortSignal
) {
  const response = await tenraiGet<TenraiRelationResponse>(
    `/anime/${id}/relations`,
    {
      signal,
      priority: "background",
      cacheMs: 24 * 60 * 60 * 1000,
      cacheStorage: "local"
    }
  );
  return response.data
    .filter((relation) => relation.relation.toLowerCase() === "sequel")
    .flatMap((relation) => relation.entry)
    .filter(isAnimeRelationEntry)
    .map((entry) => entry.mal_id);
}
