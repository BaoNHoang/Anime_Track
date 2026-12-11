import {
  normalizeReleaseNotificationState,
  type ReleaseNotification,
  type ReleaseNotificationState
} from "../../domain/notifications/releaseNotifications";
import { notificationRepository } from "../storage/notificationRepository";

type RequestOptions = {
  method?: "GET" | "PUT" | "DELETE";
  body?: unknown;
  notificationId?: string;
};

const INBOX_FRESHNESS_MS = 2 * 60 * 1000;
const pendingRequests = new Map<string, Promise<ReleaseNotificationState>>();

async function notificationRequest(expectedUserId: string, options: RequestOptions): Promise<ReleaseNotificationState> {
  const query = options.notificationId
    ? `?id=${encodeURIComponent(options.notificationId)}`
    : "";
  let response: Response;
  try {
    response = await fetch(`/api/notifications${query}`, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      signal: AbortSignal.timeout(15000),
      headers: {
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
        "X-Banime-User": expectedUserId
      },
      body:
        options.body === undefined
          ? undefined
          : JSON.stringify(options.body)
    });
  } catch {
    throw new Error("Notifications could not be reached. Try again shortly.");
  }

  const responseText = await response.text();
  let value: unknown;
  try {
    value = responseText ? JSON.parse(responseText) : {};
  } catch {
    throw new Error("Notifications returned an invalid response.");
  }
  if (!response.ok) {
    const message =
      value && typeof value === "object" && "error" in value &&
      typeof value.error === "string"
        ? value.error
        : "Notifications could not be synchronized.";
    throw new Error(message);
  }
  return normalizeReleaseNotificationState(value);
}

function readOrWriteInbox(ownerId: string, options: RequestOptions = {}, force = false): Promise<ReleaseNotificationState> {
  const work = async () => {
    if (!options.method && !force) {
      const cached = notificationRepository.get(ownerId);
      const age = Date.now() - (cached.verifiedAt ?? -Infinity);
      if (age >= 0 && age < INBOX_FRESHNESS_MS) return cached;
    }
    const state = await notificationRequest(ownerId, options);
    notificationRepository.save(ownerId, { ...state, verifiedAt: Date.now() });
    return state;
  };

  // Check freshness after acquiring the lock so a waiting tab can reuse the response.
  if (navigator.locks) return navigator.locks.request(`banime:inbox:${ownerId}`, work);
  const pending = pendingRequests.get(ownerId);
  const request = pending ? pending.then(work, work) : work();
  pendingRequests.set(ownerId, request);
  return request.finally(() => {
    if (pendingRequests.get(ownerId) === request) pendingRequests.delete(ownerId);
  });
}

export const notificationCloudRepository = {
  get: (expectedUserId: string, force = false) => readOrWriteInbox(expectedUserId, {}, force),

  sync(
    lastCheckedAt: string,
    notifications: ReleaseNotification[],
    seenSeasonIds: number[],
    removedNotificationIds: string[],
    expectedUserId: string
  ) {
    return readOrWriteInbox(expectedUserId, {
      method: "PUT",
      body: {
        lastCheckedAt,
        notifications,
        seenSeasonIds,
        removedNotificationIds
      }
    });
  },

  remove(notificationId: string, expectedUserId: string) {
    return readOrWriteInbox(expectedUserId, {
      method: "DELETE",
      notificationId
    });
  },

  clear(expectedUserId: string) {
    return readOrWriteInbox(expectedUserId, { method: "DELETE" });
  }
};
