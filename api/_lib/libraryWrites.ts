import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, enforceAuthRateLimit, type ApiRequest } from "./http.js";

export function enforceLibraryWriteLimit(request: ApiRequest, userId: string) {
  return enforceAuthRateLimit(request, "library-write", {
    limit: 60,
    ipLimit: 180,
    windowSeconds: 60,
    subject: userId
  });
}

export async function removeLibraryItems(client: SupabaseClient, userId: string, animeIds: number[]) {
  const { error } = await client
    .from("tracked_anime")
    .delete()
    .eq("user_id", userId)
    .in("anime_id", animeIds);
  if (error) throw new ApiError(502, "Cloud library could not be updated.");
}
