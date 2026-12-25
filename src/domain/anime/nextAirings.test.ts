import { describe, expect, it } from "vitest";
import type { Anime } from "./types.js";
import { selectNextAirings } from "./nextAirings.js";

function airing(id: number, day: string): Anime {
  return {
    id, title: `Anime ${id}`, imageUrl: "", largeImageUrl: "", synopsis: "",
    status: "Currently Airing", type: "TV", genres: [], studios: [], url: "",
    broadcast: { day, time: "12:00", timezone: "UTC" }
  };
}

describe("selectNextAirings", () => {
  const items = [
    airing(1, "Mondays"), airing(2, "Tuesdays"), airing(3, "Wednesdays"),
    airing(4, "Thursdays"), airing(5, "Fridays"), airing(6, "Saturdays")
  ];

  it("picks the five highest-rated titles that have an upcoming broadcast", () => {
    const scores = [7, 8, 8.5, 9, 9.2, 9.5];
    const rated = items.map((item, index) => ({ ...item, score: scores[index] }));
    const noSchedule = { ...airing(7, ""), score: 10 };
    expect(selectNextAirings([...rated, noSchedule], new Date("2026-10-26T11:00:00Z"))
      .map((entry) => entry.anime.id)).toEqual([6, 5, 4, 3, 2]);
  });

  it("shows at most five unrated broadcasts in time order", () => {
    expect(selectNextAirings(items, new Date("2026-10-26T11:00:00Z"))
      .map((entry) => entry.anime.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it("breaks score ties by the next broadcast after the current time", () => {
    const tied = items.map((item) => ({ ...item, score: 8 }));
    expect(selectNextAirings(tied, new Date("2026-10-26T12:01:00Z"))
      .map((entry) => entry.anime.id)).toEqual([2, 3, 4, 5, 6]);
  });
});
