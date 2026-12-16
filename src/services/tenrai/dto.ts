export interface TenraiAnimeDto {
  mal_id: number;
  url: string;
  images: {
    jpg: {
      image_url: string;
      large_image_url: string;
    };
  };
  trailer?: {
    url?: string | null;
    images?: {
      large_image_url?: string | null;
      maximum_image_url?: string | null;
    };
  };
  title: string;
  title_english?: string | null;
  type?: string | null;
  episodes?: number | null;
  status?: string | null;
  duration?: string | null;
  rating?: string | null;
  score?: number | null;
  rank?: number | null;
  popularity?: number | null;
  synopsis?: string | null;
  season?: string | null;
  year?: number | null;
  aired?: {
    from?: string | null;
    to?: string | null;
  } | null;
  broadcast?: {
    day?: string | null;
    time?: string | null;
    timezone?: string | null;
    string?: string | null;
  } | null;
  genres?: Array<{ name: string }>;
  studios?: Array<{ name: string }>;
  streaming?: Array<{ name: string; url: string }>;
  relations?: TenraiAnimeRelationDto[];
}

export interface TenraiPagination {
  current_page: number;
  has_next_page: boolean;
  last_visible_page?: number;
}

export interface TenraiListResponse {
  data: TenraiAnimeDto[];
  pagination: TenraiPagination;
}

export interface TenraiItemResponse {
  data: TenraiAnimeDto;
}

export interface TenraiAnimeRelationDto {
  relation: string;
  entry: Array<{
    mal_id: number;
    type: string;
    name?: string;
  }>;
}

export interface TenraiRelationResponse {
  data: TenraiAnimeRelationDto[];
}
