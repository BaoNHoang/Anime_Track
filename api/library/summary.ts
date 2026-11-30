import type { ServerResponse } from "node:http";
import type { ProfileSummary } from "../../src/domain/tracker/profileSummary.js";
import {
  ApiError,
  requireMethod,
  sendError,
  sendJson,
  type ApiRequest
} from "../_lib/http.js";
import { authenticateRequest } from "../_lib/supabase.js";

export default async function handler(
  request: ApiRequest,
  response: ServerResponse
) {
  try {
    requireMethod(request, ["GET"]);
    const auth = await authenticateRequest(request, response);
    const { data: summary, error } = await auth.client
      .rpc("get_library_profile_summary")
      .overrideTypes<ProfileSummary, { merge: false }>();
    if (error || !summary) {
      throw new ApiError(502, "Profile summary could not be loaded.");
    }

    sendJson(response, 200, { summary });
  } catch (error) {
    sendError(response, error);
  }
}
