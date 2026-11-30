import { describe, expect, it } from "vitest";
import type { Anime } from "./types";
import { formatAiringDate, formatAiringRelative, formatNextAiring, getNextAiringAt } from "./airing";

const anime: Anime = {
  id: 62568,
  title: "Dr. Stone: Science Future Part 3",
  imageUrl: "",
  largeImageUrl: "",
  synopsis: "",
  status: "Currently Airing",
  type: "TV",
  broadcast: {
    day: "Thursdays",
    time: "22:00",
    timezone: "Asia/Tokyo"
  },
  genres: [],
  studios: [],
  url: ""
};

describe("getNextAiringAt", () => {
  it("converts the next weekly broadcast to UTC", () => {
    const now = new Date("2026-06-06T16:00:00.000Z");

    expect(getNextAiringAt(anime, now)?.toISOString()).toBe(
      "2026-06-11T13:00:00.000Z"
    );
  });
});

it("uses the same broadcast date for the local time and countdown", () => {
  const now = new Date("2026-06-11T12:00:00.000Z");
  const broadcast = new Date("2026-06-11T13:00:00.000Z");

  expect(formatAiringRelative(broadcast, now)).toBe("in 1 hour");
  expect(formatNextAiring(anime, now)).toBe(`${formatAiringDate(broadcast)} - in 1 hour`);
});
