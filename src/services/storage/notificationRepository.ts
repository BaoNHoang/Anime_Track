import type {
  ReleaseNotificationState
} from "../../domain/notifications/releaseNotifications";
import { normalizeReleaseNotificationState } from "../../domain/notifications/releaseNotifications";

const STORAGE_PREFIX = "banime:release-notifications:v1:";
type InboxSnapshot = ReleaseNotificationState & { verifiedAt?: number };

function storageKey(ownerId: string) {
  return `${STORAGE_PREFIX}${encodeURIComponent(ownerId)}`;
}

export const notificationRepository = {
  get(ownerId: string): InboxSnapshot {
    try {
      const stored = window.localStorage.getItem(storageKey(ownerId));
      if (!stored) return { notifications: [], seenSeasonIds: [] };
      const value: unknown = JSON.parse(stored);
      const state = normalizeReleaseNotificationState(value);
      if (value && typeof value === "object" && "verifiedAt" in value && typeof value.verifiedAt === "number") {
        return { ...state, verifiedAt: value.verifiedAt };
      }
      return state;
    } catch {
      return { notifications: [], seenSeasonIds: [] };
    }
  },

  save(ownerId: string, state: InboxSnapshot) {
    try {
      window.localStorage.setItem(storageKey(ownerId), JSON.stringify(state));
    } catch {
      // The in-memory state still works when browser storage is unavailable.
    }
  },

  remove(ownerId: string) {
    try {
      window.localStorage.removeItem(storageKey(ownerId));
    } catch {
      // A failed cleanup does not affect the cloud notification source of truth.
    }
  }
};
