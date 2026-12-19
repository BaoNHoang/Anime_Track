import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import type { Anime } from "../../domain/anime/types";
import { prepareLibraryImport } from "../../domain/tracker/importPreview";
import { MAX_LIBRARY_ITEMS } from "../../domain/tracker/import";
import { resolveTrackingProgress } from "../../domain/tracker/progress";
import {
  historyForProgress,
  updateEpisodeHistory,
  watchedEpisodeNumbers
} from "../../domain/tracker/episodes";
import { startRewatch as createRewatch } from "../../domain/tracker/rewatch";
import { undoEpisodeUpdate } from "../../domain/tracker/undoEpisode";
import { normalizeStoredUserScore } from "../../domain/tracker/score";
import type {
  TrackedAnime,
  TrackingStatus
} from "../../domain/tracker/types";
import { trackerRepository } from "../../services/storage/trackerRepository";
import { trackerCloudRepository } from "../../services/supabase/trackerCloudRepository";
import {
  cloudLibraryCache, isFreshCloudLibrary, type CloudLibraryVerification
} from "../../services/storage/cloudLibraryCache";
import { useCloudAuth } from "./useCloudAuth";
import {
  TrackerContext,
  type TrackerContextValue
} from "./trackerContext";

import { libraryOutbox } from "../../services/storage/libraryOutbox";

const EMPTY_ITEMS: TrackedAnime[] = [];

export function TrackerProvider({ children }: PropsWithChildren) {
  const { configured, user, initialized } = useCloudAuth();
  const [items, setItems] = useState<TrackedAnime[]>(() =>
    configured ? EMPTY_ITEMS : trackerRepository.getAll()
  );
  const [syncStatus, setSyncStatus] = useState<
    "local" | "syncing" | "synced" | "error"
  >("local");
  const [syncError, setSyncError] = useState<string>();
  const [hydratedUserId, setHydratedUserId] = useState<string>();
  const [uncachedUserId, setUncachedUserId] = useState<string>();
  const undoToken = useRef(0);
  const importUndoToken = useRef(0);
  const importUndoRef = useRef<{
    token: number; owner?: string; before: TrackedAnime[]; after: TrackedAnime[];
  } | undefined>(undefined);
  const [episodeUndo, setEpisodeUndo] = useState<{
    token: number;
    message: string;
    owner?: string;
    before: TrackedAnime;
    after: TrackedAnime;
  }>();
  const itemsRef = useRef(items);
  const syncedUserRef = useRef<string | undefined>(undefined);
  const lastCloudReadRef = useRef<CloudLibraryVerification>({});
  const refreshFlightRef = useRef<{ owner: string; promise: Promise<boolean> } | undefined>(undefined);
  const userId = user?.id;
  const activeUserIdRef = useRef(userId);
  const isReady =
    !configured || Boolean(user && hydratedUserId === user.id);
  const isLoadingUncachedLibrary = Boolean(userId && uncachedUserId === userId && !isReady);

  useEffect(() => {
    activeUserIdRef.current = userId;
  }, [userId]);

  const enqueueCloud = useCallback(() => {
    const owner = activeUserIdRef.current;
    if (!owner) return;
    setSyncStatus("syncing");
    setSyncError(undefined);
    void libraryOutbox.flush(owner, () => activeUserIdRef.current === owner)
      .then(() => { if (activeUserIdRef.current === owner) setSyncStatus("synced"); })
      .catch((error: unknown) => {
        if (activeUserIdRef.current !== owner) return;
        setSyncStatus("error");
        setSyncError(error instanceof Error ? error.message : "Sync failed.");
      });
  }, []);

  const saveItems = useCallback((next: TrackedAnime[], trackChanges = true) => {
    const owner = activeUserIdRef.current;
    if (owner && trackChanges) {
      try { libraryOutbox.record(owner, itemsRef.current, next); }
      catch {
        setSyncStatus("error");
        setSyncError("This device could not save the edit. Free site storage or export a backup and try again.");
        return false;
      }
    }
    itemsRef.current = next;
    setItems(next);
    if (owner) {
      const verification = lastCloudReadRef.current;
      void cloudLibraryCache.save(owner, next, trackChanges ? { revision: verification.revision } : verification);
      if (trackChanges) enqueueCloud();
    } else {
      trackerRepository.save(next);
    }
    return true;
  }, [enqueueCloud]);

  const readCloudLibrary = useCallback(async (owner: string, isCancelled?: () => boolean) => {
    const beforeRequest = itemsRef.current;
    const result = await trackerCloudRepository.readLibrary(owner, lastCloudReadRef.current.revision);
    if (isCancelled?.() || activeUserIdRef.current !== owner || itemsRef.current !== beforeRequest) return false;
    // Preserve the cached snapshot for a matching revision. For changed data,
    // pending edits win over the download until the outbox acknowledges them.
    const next = result.items && libraryOutbox.overlay(owner, result.items);
    lastCloudReadRef.current = { verifiedAt: Date.now(), revision: result.revision };
    if (next) saveItems(next, false);
    return true;
  }, [saveItems]);

  useEffect(() => {
    window.addEventListener("online", enqueueCloud);
    return () => window.removeEventListener("online", enqueueCloud);
  }, [enqueueCloud]);

  const refreshLibrary = useCallback((): Promise<boolean> => {
    const owner = userId;
    if (!owner || hydratedUserId !== owner || !navigator.onLine) return Promise.resolve(false);
    if (refreshFlightRef.current?.owner === owner) return refreshFlightRef.current.promise;
    setSyncStatus("syncing");
    setSyncError(undefined);
    const flight = readCloudLibrary(owner)
      .then((refreshed) => {
        if (activeUserIdRef.current !== owner) return false;
        enqueueCloud();
        return refreshed;
      })
      .catch((error: unknown) => {
        if (activeUserIdRef.current === owner) {
          setSyncStatus("error");
          setSyncError(error instanceof Error ? error.message : "Cloud sync failed.");
        }
        return false;
      })
      .finally(() => {
        if (refreshFlightRef.current?.owner === owner) refreshFlightRef.current = undefined;
      });
    refreshFlightRef.current = { owner, promise: flight };
    return flight;
  }, [enqueueCloud, hydratedUserId, readCloudLibrary, userId]);

  useEffect(() => {
    if (!userId || hydratedUserId !== userId) return;
    const refreshWhenVisible = () => {
      if (document.visibilityState !== "visible" || !navigator.onLine || syncStatus === "syncing") return;
      if (!isFreshCloudLibrary(lastCloudReadRef.current)) void refreshLibrary();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => document.removeEventListener("visibilitychange", refreshWhenVisible);
  }, [hydratedUserId, refreshLibrary, syncStatus, userId]);

  useEffect(() => {
    if (!initialized) return;
    if (!configured) return;
    if (!userId) {
      const previousUserId = syncedUserRef.current;
      syncedUserRef.current = undefined;
      lastCloudReadRef.current = {};
      importUndoRef.current = undefined;
      if (previousUserId) void cloudLibraryCache.clear(previousUserId);
      trackerRepository.clear();
      void Promise.resolve().then(() => {
        itemsRef.current = [];
        setItems([]);
        setUncachedUserId(undefined);
        setHydratedUserId(undefined);
        setSyncStatus("local");
        setSyncError(undefined);
      });
      return;
    }
    if (syncedUserRef.current !== userId) {
      lastCloudReadRef.current = {};
      importUndoRef.current = undefined;
    }
    syncedUserRef.current = userId;

    let cancelled = false;
    const synchronize = async () => {
      await Promise.resolve();
      if (cancelled) return;
      itemsRef.current = [];
      setItems([]);
      setUncachedUserId(undefined);
      setHydratedUserId(undefined);
      setSyncStatus("syncing");
      setSyncError(undefined);

      const cachedLibrary = await cloudLibraryCache.get(userId);
      if (cancelled) return;
      if (cachedLibrary) {
        const restored = libraryOutbox.overlay(userId, cachedLibrary.items);
        const { verifiedAt, revision } = cachedLibrary;
        lastCloudReadRef.current = { verifiedAt, revision };
        itemsRef.current = restored;
        setItems(restored);
        setHydratedUserId(userId);
        if (navigator.onLine && isFreshCloudLibrary(cachedLibrary)) {
          enqueueCloud();
          return;
        }
      }

      if (!cachedLibrary) setUncachedUserId(userId);
      try {
        await readCloudLibrary(userId, () => cancelled);
        if (cancelled || activeUserIdRef.current !== userId) return;
        setHydratedUserId(userId);
        enqueueCloud();
        return;
      } catch (error: unknown) {
        if (cancelled) return;
        setSyncStatus("error");
        setSyncError(
          error instanceof Error ? error.message : "Cloud sync failed."
        );
      }
    };

    void synchronize();

    return () => {
      cancelled = true;
    };
  }, [configured, initialized, readCloudLibrary, userId, enqueueCloud]);

  const addAnime = useCallback(
    (anime: Anime, status: TrackingStatus = "plan_to_watch") => {
      if (!isReady) return;
      if (itemsRef.current.some((item) => item.anime.id === anime.id)) return;
      const created = trackerRepository.create(anime, status);
      saveItems([created, ...itemsRef.current]);
    },
    [isReady, saveItems]
  );

  const updateAnime = useCallback(
    (
      animeId: number,
      updates: Partial<
        Pick<TrackedAnime, "status" | "progress" | "episodeHistory" | "releaseNotificationMode" | "userScore" | "notes">
      >
    ) => {
      if (!isReady) return false;
      let updatedItem: TrackedAnime | undefined;
      const next = itemsRef.current.map((item) => {
        if (item.anime.id !== animeId) return item;
        const progress = resolveTrackingProgress(item, updates);
        const normalizedUpdates =
          "userScore" in updates
            ? {
                ...updates,
                userScore: normalizeStoredUserScore(updates.userScore)
              }
            : updates;
        const episodeHistory = "episodeHistory" in normalizedUpdates
          ? normalizedUpdates.episodeHistory
          : "progress" in normalizedUpdates
            ? historyForProgress(item, progress)
            : item.episodeHistory;
        updatedItem = {
          ...item,
          ...normalizedUpdates,
          progress,
          episodeHistory,
          completedAt: (normalizedUpdates.status ?? item.status) === "completed"
            ? item.status === "completed" ? item.completedAt ?? item.updatedAt : new Date().toISOString()
            : undefined,
          updatedAt: new Date().toISOString()
        };
        return updatedItem;
      });
      return Boolean(updatedItem) && saveItems(next);
    },
    [isReady, saveItems]
  );

  const setEpisodeWatched = useCallback(
    (animeId: number, episode: number, watched: boolean, watchedAt?: string) => {
      const item = itemsRef.current.find((entry) => entry.anime.id === animeId);
      if (!item) return;
      const newlyWatched = watched && !watchedEpisodeNumbers(item).has(episode);
      const saved = updateAnime(
        animeId,
        updateEpisodeHistory(item, episode, watched, watchedAt)
      );
      if (saved && newlyWatched) {
        const after = itemsRef.current.find((entry) => entry.anime.id === animeId)!;
        setEpisodeUndo({
          token: ++undoToken.current,
          message: `Episode ${episode} watched · ${item.anime.titleEnglish || item.anime.title}`,
          owner: activeUserIdRef.current,
          before: item,
          after
        });
      }
    },
    [updateAnime]
  );

  const startRewatch = useCallback((animeId: number) => {
    if (!isReady) return;
    const item = itemsRef.current.find((entry) => entry.anime.id === animeId);
    if (!item) return;
    const rewatch = createRewatch(item);
    if (!saveItems(itemsRef.current.map((entry) => entry === item ? rewatch : entry))) return;
    setEpisodeUndo(undefined);
  }, [isReady, saveItems]);

  const dismissEpisodeUndo = useCallback(() => setEpisodeUndo(undefined), []);
  const undoEpisode = useCallback(() => {
    if (!isReady || !episodeUndo || episodeUndo.owner !== activeUserIdRef.current) return;
    const current = itemsRef.current.find((item) => item.anime.id === episodeUndo.before.anime.id);
    const restored = current && undoEpisodeUpdate(current, episodeUndo.before, episodeUndo.after);
    if (current && restored) {
      const next = { ...current, ...restored, updatedAt: new Date().toISOString() };
      if (!saveItems(itemsRef.current.map((item) => item === current ? next : item))) return;
    }
    setEpisodeUndo(undefined);
  }, [episodeUndo, isReady, saveItems]);

  const removeAnime = useCallback(
    (animeId: number) => {
      if (!isReady) return;
      saveItems(
        itemsRef.current.filter((item) => item.anime.id !== animeId)
      );
    },
    [isReady, saveItems]
  );

  const importItems = useCallback(
    (
      importedItems: TrackedAnime[],
      options: { replaceOnEqualUpdatedAt?: boolean; continueUndoToken?: number } = {}
    ) => {
      const { preview, merged } = prepareLibraryImport(itemsRef.current, importedItems, options);
      if (!isReady || preview.total > MAX_LIBRARY_ITEMS) {
        return { ...preview, applied: false };
      }
      const previousUndo = importUndoRef.current;
      if (options.continueUndoToken &&
        (previousUndo?.token !== options.continueUndoToken ||
          previousUndo.after !== itemsRef.current || previousUndo.owner !== activeUserIdRef.current)) {
        return { ...preview, applied: false };
      }
      if (!preview.added && !preview.updated) return { ...preview, applied: false };

      const before = options.continueUndoToken ? previousUndo!.before : itemsRef.current;
      if (!saveItems(merged)) return { ...preview, applied: false };
      const token = options.continueUndoToken ?? ++importUndoToken.current;
      importUndoRef.current = { token, owner: activeUserIdRef.current, before, after: merged };
      return { ...preview, applied: true, undoToken: token };
    },
    [isReady, saveItems]
  );

  const undoImport = useCallback((token: number) => {
    const undo = importUndoRef.current;
    if (!isReady || !undo || undo.token !== token || undo.owner !== activeUserIdRef.current ||
      undo.after !== itemsRef.current) return false;
    if (!saveItems(undo.before)) return false;
    importUndoRef.current = undefined;
    return true;
  }, [isReady, saveItems]);

  const visibleItems = isReady ? items : EMPTY_ITEMS;
  const value = useMemo<TrackerContextValue>(
    () => ({
      items: visibleItems,
      canManage: isReady,
      isReady,
      isLoadingUncachedLibrary,
      syncStatus: user ? syncStatus : "local",
      syncError: user ? syncError : undefined,
      refreshLibrary,
      getTracked: (animeId) =>
        visibleItems.find((item) => item.anime.id === animeId),
      addAnime,
      updateAnime,
      setEpisodeWatched,
      startRewatch,
      episodeUndo: episodeUndo && episodeUndo.owner === user?.id && isReady &&
        items.some((item) => item.anime.id === episodeUndo?.before.anime.id &&
          undoEpisodeUpdate(item, episodeUndo.before, episodeUndo.after))
        ? { token: episodeUndo.token, message: episodeUndo.message } : undefined,
      undoEpisode,
      dismissEpisodeUndo,
      removeAnime,
      importItems,
      undoImport
    }),
    [
      addAnime,
      importItems,
      undoImport,
      isReady,
      items,
      isLoadingUncachedLibrary,
      refreshLibrary,
      removeAnime,
      syncError,
      syncStatus,
      updateAnime,
      setEpisodeWatched,
      startRewatch,
      episodeUndo,
      undoEpisode,
      visibleItems,
      dismissEpisodeUndo,
      user
    ]
  );

  return (
    <TrackerContext.Provider value={value}>
      {children}
    </TrackerContext.Provider>
  );
}
