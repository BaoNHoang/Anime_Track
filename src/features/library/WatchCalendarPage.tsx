import { useQueries } from "@tanstack/react-query";
import { useState } from "react";
import { useTracker } from "../../app/providers/useTracker";
import { useAnimePanel } from "../../app/providers/useAnimePanel";
import { isWatchCalendarCandidate, watchCalendar } from "../../domain/anime/calendar";
import type { TrackedAnime } from "../../domain/tracker/types";
import { animeDetailsQueryOptions } from "../../hooks/useAnimeQueries";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  PlayCircle,
  Shuffle
} from "../../components/OwnedIcons";
import { LibraryTools } from "./LibraryTools";
import { ImageWithFallback } from "../../components/ImageWithFallback";

const dayHeading = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric"
});
const weekdayHeading = new Intl.DateTimeFormat(undefined, { weekday: "long" });
const broadcastTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const CALENDAR_REFRESH_MS = 30 * 60 * 1000;

function animeTitle(item: TrackedAnime) {
  return item.anime.titleEnglish || item.anime.title;
}

export function WatchCalendarPage() {
  const { items, isReady, setEpisodeWatched } = useTracker();
  const { openAnime } = useAnimePanel();
  const [offset, setOffset] = useState(0);
  const [pickedAnimeId, setPickedAnimeId] = useState<number>();
  const candidates = isReady ? items.filter(isWatchCalendarCandidate) : [];
  const catalog = useQueries({
    queries: candidates.map(({ anime }) => ({
      ...animeDetailsQueryOptions(anime.id),
      refetchOnWindowFocus: true,
      refetchInterval: CALENDAR_REFRESH_MS
    }))
  });
  const schedule = candidates.flatMap((item, index) => {
    const result = catalog[index];
    return result.isSuccess ? [{ ...item, anime: result.data.anime }] : [];
  });
  const checkingSchedule = catalog.some((result) => result.isFetching);
  const incompleteSchedule = catalog.some((result) => result.isError || result.fetchStatus === "paused");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  today.setDate(today.getDate() + offset);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() + index);
    return date;
  });
  const end = new Date(today);
  end.setDate(end.getDate() + 7);
  const events = watchCalendar(schedule, today, end);
  const eventsByDay = new Map<string, typeof events>();
  for (const event of events) {
    const key = event.at.toDateString();
    const dayEvents = eventsByDay.get(key);
    if (dayEvents) dayEvents.push(event);
    else eventsByDay.set(key, [event]);
  }
  const watchable = items.filter(
    (item) => item.status === "watching" || item.status === "plan_to_watch"
  );
  const active = watchable.filter((item) => item.status === "watching");
  const pick = watchable.find((item) => item.anime.id === pickedAnimeId);

  function pickForTonight() {
    setPickedAnimeId(watchable[Math.floor(Math.random() * watchable.length)]?.anime.id);
  }

  return (
    <div className="page-stack">
      <LibraryTools />
      <h1 className="visually-hidden">Watch calendar</h1>

      {pick && (
        <section className="watch-planner__pick" aria-live="polite">
          <ImageWithFallback src={pick.anime.imageUrl} fallbackSrc={pick.anime.largeImageUrl} fallback={<span className="small-image-fallback" aria-hidden="true" />} />
          <div>
            <span>Tonight&apos;s pick</span>
            <h2>{animeTitle(pick)}</h2>
            <p>
              {pick.status === "watching"
                ? `Continue with episode ${pick.progress + 1}.`
                : "A title from your plan-to-watch list."}
            </p>
          </div>
          <button className="button" onClick={() => openAnime(pick.anime)}>
            Open details <ChevronRight size={16} />
          </button>
        </section>
      )}

      <section className="watch-planner__overview" aria-label="Planner summary">
        <div>
          <CalendarDays size={18} />
          <span><strong>{events.length}</strong> airings this week</span>
        </div>
        <div>
          <PlayCircle size={18} />
          <span><strong>{active.length}</strong> titles in progress</span>
        </div>
        <p>Broadcast times are weekly estimates. Streaming releases, breaks, and delays can differ.</p>
      </section>

      <div className="watch-planner__controls" aria-label="Calendar range">
        <button className="button button--ghost" onClick={() => setOffset((value) => value - 7)}>
          <ChevronLeft size={16} /> Previous week
        </button>
        <button className="button button--ghost" onClick={() => setOffset(0)}>Today</button>
        <button className="button button--ghost" onClick={() => setOffset((value) => value + 7)}>
          Next week <ChevronRight size={16} />
        </button>
        <button className="button" onClick={pickForTonight} disabled={!watchable.length}>
          <Shuffle size={16} /> Pick something for tonight
        </button>
        <span>{dayHeading.format(today)} – {dayHeading.format(days[6])}</span>
      </div>

      {checkingSchedule && <p role="status">Checking current airing times…</p>}
      {!checkingSchedule && incompleteSchedule && <p role="status">Some airing times could not be checked.</p>}

      {!isReady ? (
        <p role="status">Loading your watch calendar…</p>
      ) : (
        <section className="watch-planner__week" aria-label="Seven day watch plan">
          {days.map((day, index) => {
            const dayEvents = eventsByDay.get(day.toDateString()) ?? [];
            return (
              <section className="watch-planner__day" key={day.toISOString()}>
                <h2>{index === 0 && offset === 0 ? "Today" : weekdayHeading.format(day)}</h2>
                <time dateTime={day.toISOString()}>{dayHeading.format(day)}</time>
                {dayEvents.length ? (
                  <div>
                    {dayEvents.map(({ item, at, premiere }) => (
                      <article key={`${item.anime.id}-${at.toISOString()}`}>
                        <button onClick={() => openAnime(item.anime)}>
                          <ImageWithFallback src={item.anime.imageUrl} fallbackSrc={item.anime.largeImageUrl} loading="lazy" fallback={<span className="watch-planner__poster-fallback" />} />
                          <span>
                            <strong>{animeTitle(item)}</strong>
                            {premiere && <small>Premiere</small>}
                            <time dateTime={at.toISOString()}>{broadcastTime.format(at)}</time>
                          </span>
                        </button>
                      </article>
                    ))}
                  </div>
                ) : !checkingSchedule && <p>No planned broadcasts</p>}
              </section>
            );
          })}
        </section>
      )}

      {active.length > 0 && (
        <section className="watch-planner__continue" aria-labelledby="continue-title">
          <div>
            <h2 id="continue-title">Continue watching</h2>
            <p>Log an episode without leaving your plan.</p>
          </div>
          <div>
            {active.slice(0, 4).map((item) => {
              const complete = Boolean(item.anime.episodes && item.progress >= item.anime.episodes);
              return (
                <article key={item.anime.id}>
                  <ImageWithFallback src={item.anime.imageUrl} fallbackSrc={item.anime.largeImageUrl} loading="lazy" fallback={<span className="small-image-fallback" aria-hidden="true" />} />
                  <div>
                    <button onClick={() => openAnime(item.anime)}>{animeTitle(item)}</button>
                    <span>{item.progress} / {item.anime.episodes ?? "?"} episodes</span>
                  </div>
                  <button
                    className="button button--compact"
                    disabled={complete}
                    onClick={() => setEpisodeWatched(item.anime.id, item.progress + 1, true)}
                  >
                    <PlayCircle size={15} /> {complete ? "Complete" : `Log ep. ${item.progress + 1}`}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {!events.length && isReady && !watchable.length && (
        <section className="empty-state watch-planner__empty">
          <CalendarDays size={26} />
          <h2>Your watch week starts with a title.</h2>
          <p>Add currently airing or upcoming anime to your library to see their schedule here.</p>
        </section>
      )}
    </div>
  );
}
