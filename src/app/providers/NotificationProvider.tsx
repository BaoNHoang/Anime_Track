import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import {
  findReleasedAnime,
  getReleaseNotificationChanges,
  mergeReleaseNotifications,
  pruneReleaseNotifications,
  type ReleaseNotification
} from "../../domain/notifications/releaseNotifications";
import { notificationRepository } from "../../services/storage/notificationRepository";
import { notificationCloudRepository } from "../../services/notifications/notificationCloudRepository";
import { findUpcomingSeasonNotifications } from "../../services/tenrai/seasonNotifications";
import { NotificationContext } from "./notificationContext";
import { useCloudAuth } from "./useCloudAuth";
import { useTracker } from "./useTracker";

const LOCAL_CHECK_INTERVAL_MS = 20 * 1000;
const CLOUD_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const CLOUD_CURSOR_INTERVAL_MS = 15 * 60 * 1000;
const SEASON_CHECK_INTERVAL_MS = 5 * 60 * 1000;
type ReleaseCheck = { owner: string; forced: boolean; promise: Promise<void> };

export function NotificationProvider({ children }: PropsWithChildren) {
  const { configured, initialized, user } = useCloudAuth();
  const { isReady, items } = useTracker();
  const itemsRef = useRef(items);
  const activeOwnerRef = useRef<string | undefined>(undefined);
  const checkingRef = useRef<ReleaseCheck | undefined>(undefined);
  const seasonOffsetRef = useRef(0);
  const seasonAbortRef = useRef<AbortController | undefined>(undefined);
  const seasonCheckRef = useRef<{ owner: string; at: number } | undefined>(undefined);
  const [error, setError] = useState<string>();
  const [notifications, setNotifications] = useState<ReleaseNotification[]>([]);
  const [inboxOwner, setInboxOwner] = useState<string>();
  const ownerId = initialized
    ? configured
      ? user?.id
      : "local-profile"
    : undefined;

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    activeOwnerRef.current = ownerId;
    seasonOffsetRef.current = 0;
    return () => {
      activeOwnerRef.current = undefined;
      seasonAbortRef.current?.abort();
      seasonAbortRef.current = undefined;
    };
  }, [ownerId]);

  const runReleaseCheck = useCallback(async (ownerId: string, force: boolean) => {
    try {
      const current = configured
        ? await notificationCloudRepository.get(ownerId, force)
        : notificationRepository.get(ownerId);
      if (activeOwnerRef.current !== ownerId) return;
      setInboxOwner(ownerId);
      const now = new Date();
      // The browser check is also the recovery path when the scheduled worker
      // has not run yet. IDs are deterministic, so the two paths deduplicate.
      const released = findReleasedAnime(
        itemsRef.current,
        current.lastCheckedAt,
        now
      );
      const merged = pruneReleaseNotifications(
        mergeReleaseNotifications(current.notifications, released), itemsRef.current
      );
      const { added, removedIds } = getReleaseNotificationChanges(current.notifications, merged);
      // Keep a fallback cursor for accounts that are not processed by the worker.
      const lastChecked = Date.parse(current.lastCheckedAt ?? "");
      const cursorDue = !Number.isFinite(lastChecked) || now.getTime() - lastChecked >= CLOUD_CURSOR_INTERVAL_MS;
      const state = !configured
        ? { ...current, lastCheckedAt: now.toISOString(), notifications: merged }
        : added.length || removedIds.length || cursorDue
          ? await notificationCloudRepository.sync(now.toISOString(), added, current.seenSeasonIds, removedIds, ownerId)
          : current;
      if (activeOwnerRef.current !== ownerId) return;
      if (!configured) notificationRepository.save(ownerId, state);
      setNotifications(pruneReleaseNotifications(state.notifications, itemsRef.current));
      setError(undefined);

      // Episode delivery and inbox hydration finish before the optional catalog scan.
      const last = seasonCheckRef.current;
      if (!seasonAbortRef.current && (!last || last.owner !== ownerId || Date.now() - last.at >= SEASON_CHECK_INTERVAL_MS)
        && navigator.onLine) {
        seasonCheckRef.current = { owner: ownerId, at: Date.now() };
        const controller = new AbortController();
        seasonAbortRef.current = controller;
        const offset = seasonOffsetRef.current;
        seasonOffsetRef.current += 25;
        void findUpcomingSeasonNotifications(itemsRef.current, state.seenSeasonIds, now, {
          offset, limit: 25, signal: controller.signal
        })
          .then(async (seasons) => {
            if (controller.signal.aborted || activeOwnerRef.current !== ownerId) return;
            const knownIds = new Set(state.seenSeasonIds);
            if (!seasons.notifications.length && !seasons.seenSeasonIds.some((id) => !knownIds.has(id))) return;
            const latest = configured
              ? await notificationCloudRepository.get(ownerId)
              : notificationRepository.get(ownerId);
            if (controller.signal.aborted || activeOwnerRef.current !== ownerId) return;
            const combined = pruneReleaseNotifications(
              mergeReleaseNotifications(latest.notifications, seasons.notifications), itemsRef.current
            );
            const { added } = getReleaseNotificationChanges(latest.notifications, combined);
            const latestSeenIds = new Set(latest.seenSeasonIds);
            const seenSeasonIds = [...new Set([...latestSeenIds, ...seasons.seenSeasonIds])].slice(-500);
            if (configured && !added.length && seenSeasonIds.every((id) => latestSeenIds.has(id))) return;
            const updated = configured
              ? await notificationCloudRepository.sync(
                  latest.lastCheckedAt ?? now.toISOString(), added, seenSeasonIds,
                  [], ownerId
                )
              : { ...latest, notifications: combined, seenSeasonIds: seasons.seenSeasonIds };
            if (controller.signal.aborted || activeOwnerRef.current !== ownerId) return;
            if (!configured) notificationRepository.save(ownerId, updated);
            setNotifications(pruneReleaseNotifications(updated.notifications, itemsRef.current));
          }).catch(() => {
            if (!controller.signal.aborted && activeOwnerRef.current === ownerId) {
              seasonCheckRef.current = undefined;
              setError("Season announcements could not refresh. Episode checks will continue.");
            }
          }).finally(() => {
            if (seasonAbortRef.current === controller) seasonAbortRef.current = undefined;
          });
      }
    } catch (failure) {
      if (activeOwnerRef.current !== ownerId) return;
      setInboxOwner(ownerId);
      setNotifications(pruneReleaseNotifications(
        notificationRepository.get(ownerId).notifications, itemsRef.current
      ));
      setError(failure instanceof Error ? failure.message : "Notifications could not refresh.");
    }
  }, [configured]);

  const checkForReleases = useCallback((force = false): Promise<void> => {
    if (!ownerId || !isReady) return Promise.resolve();
    const pending = checkingRef.current;
    const previous = pending?.owner === ownerId ? pending : undefined;
    if (previous && (!force || previous.forced)) return previous.promise;

    // A push or manual refresh received during a background check needs a new read.
    const promise = (previous?.promise ?? Promise.resolve()).then(async () => {
      if (activeOwnerRef.current === ownerId) await runReleaseCheck(ownerId, force);
    }).finally(() => {
      if (checkingRef.current?.promise === promise) checkingRef.current = undefined;
    });
    checkingRef.current = { owner: ownerId, forced: force, promise };
    return promise;
  }, [isReady, ownerId, runReleaseCheck]);

  const refresh = useCallback(() => checkForReleases(true), [checkForReleases]);

  useEffect(() => {
    const initialCheck = window.setTimeout(() => void checkForReleases(), 0);
    return () => window.clearTimeout(initialCheck);
  }, [checkForReleases, items]);

  useEffect(() => {
    if (!ownerId || !isReady) return;
    const checkInForeground = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void checkForReleases();
    };
    const interval = window.setInterval(checkInForeground, configured ? CLOUD_CHECK_INTERVAL_MS : LOCAL_CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", checkInForeground);
    window.addEventListener("focus", checkInForeground);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", checkInForeground);
      window.removeEventListener("focus", checkInForeground);
    };
  }, [checkForReleases, configured, isReady, ownerId]);

  useEffect(() => {
    if (!configured || !ownerId || !("serviceWorker" in navigator)) return;
    const syncAfterPush = (event: MessageEvent<unknown>) => {
      if (
        event.data &&
        typeof event.data === "object" &&
        "type" in event.data &&
        event.data.type === "banime:release-push"
      ) {
        void refresh();
      }
    };
    navigator.serviceWorker.addEventListener("message", syncAfterPush);
    return () => navigator.serviceWorker.removeEventListener("message", syncAfterPush);
  }, [configured, ownerId, refresh]);

  const visibleNotifications = useMemo(
    () => isReady && inboxOwner === ownerId ? pruneReleaseNotifications(notifications, items) : [],
    [inboxOwner, isReady, items, notifications, ownerId]
  );

  const saveNotifications = useCallback(
    (next: ReleaseNotification[]) => {
      if (!ownerId || configured) return;
      const current = notificationRepository.get(ownerId);
      notificationRepository.save(ownerId, {
        ...current,
        notifications: next
      });
      setNotifications(next);
    },
    [configured, ownerId]
  );

  const clearNotification = useCallback(
    (notificationId: string) => {
      if (!ownerId) return;
      const next = visibleNotifications.filter(
        (notification) => notification.id !== notificationId
      );
      if (!configured) {
        saveNotifications(next);
        return;
      }
      setNotifications(next);
      void notificationCloudRepository
        .remove(notificationId, ownerId)
        .then((state) => {
          if (activeOwnerRef.current === ownerId) {
            setNotifications(
              pruneReleaseNotifications(state.notifications, itemsRef.current)
            );
          }
        })
        .catch(() => void refresh());
    },
    [configured, ownerId, refresh, saveNotifications, visibleNotifications]
  );

  const clearAllNotifications = useCallback(() => {
    if (!ownerId) return;
    if (!configured) {
      saveNotifications([]);
      return;
    }
    setNotifications([]);
    void notificationCloudRepository
      .clear(ownerId)
      .then((state) => {
        if (activeOwnerRef.current === ownerId) {
          setNotifications(
            pruneReleaseNotifications(state.notifications, itemsRef.current)
          );
        }
      })
      .catch(() => void refresh());
  }, [configured, ownerId, refresh, saveNotifications]);

  const value = useMemo(
    () => ({
      notifications: visibleNotifications,
      unreadCount: visibleNotifications.length,
      error,
      refresh,
      clearNotification,
      clearAllNotifications
    }),
    [clearAllNotifications, clearNotification, visibleNotifications, error, refresh]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}
