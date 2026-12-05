import { describe, expect, it } from "vitest";
import {
  accountAvatarId,
  accountFavorites
} from "./accountValidation.js";

const emptyFavorites = {
  anime: [],
  studios: [],
  directors: [],
  characters: []
};

describe("accountFavorites", () => {
  it("accepts a bounded ordered favorites payload", () => {
    expect(accountFavorites({
      ...emptyFavorites,
      anime: [{ id: 20, name: "Naruto", imageUrl: "https://cdn.myanimelist.net/images/anime/1/20.jpg" }]
    }).anime[0]).toMatchObject({ id: 20, name: "Naruto" });
  });

  it("rejects unsupported fields and unsafe image URLs", () => {
    expect(() => accountFavorites({ ...emptyFavorites, admin: true })).toThrow();
    expect(() => accountFavorites({
      ...emptyFavorites,
      anime: [{ id: 20, name: "Naruto", imageUrl: "javascript:alert(1)" }]
    })).toThrow();
  });
});

describe("profile picture validation", () => {
  it("accepts the Attack on Titan presets for signed-in accounts", () => {
    for (const id of ["aot-eren", "aot-mikasa", "aot-levi", "aot-armin"]) {
      expect(accountAvatarId(id)).toBe(id);
    }
  });

  it("accepts the Mushoku Tensei presets for signed-in accounts", () => {
    for (const id of ["mushoku-rudeus", "mushoku-eris", "mushoku-roxy", "mushoku-sylphiette"]) {
      expect(accountAvatarId(id)).toBe(id);
    }
  });

  it("rejects unknown profile pictures", () => {
    expect(() => accountAvatarId("aot-unknown")).toThrow("Profile picture is invalid.");
  });
});
