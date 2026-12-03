import type { ServerResponse } from "node:http";
import { isLibraryAnimeId } from "../../src/domain/tracker/libraryWriteLimits.js";
import {
  ApiError,
  requireMethod,
  requireSameOrigin,
  routeParameter,
  sendError,
  sendJson,
  type ApiRequest
} from "../_lib/http.js";
import { enforceLibraryWriteLimit, removeLibraryItems } from "../_lib/libraryWrites.js";
import { authenticateRequest } from "../_lib/supabase.js";

export default async function handler(
  request: ApiRequest,
  response: ServerResponse
) {
  try {
    requireMethod(request, "DELETE");
    requireSameOrigin(request);
    const rawId = routeParameter(request, "animeId");
    const animeId = Number(rawId);
    if (!isLibraryAnimeId(animeId)) {
      throw new ApiError(400, "Anime ID is invalid.");
    }
    const auth = await authenticateRequest(request, response);
    await enforceLibraryWriteLimit(request, auth.user.id);
    await removeLibraryItems(auth.client, auth.user.id, [animeId]);
    sendJson(response, 200, { removed: animeId });
  } catch (error) {
    sendError(response, error);
  }
}
