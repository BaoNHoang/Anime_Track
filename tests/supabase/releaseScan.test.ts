import { describe, expect, it } from "vitest";
import { nextTrackedUserId } from "../../supabase/functions/_shared/releaseScan";

describe("release scan scheduling", () => {
  it("rotates by worker position, regardless of user-editable release dates", async () => {
    const users = ["a", "b", "c"];
    const findAfter = async (after: string | null) => users.find((user) => after === null || user > after);
    expect(await nextTrackedUserId(null, findAfter)).toBe("a");
    expect(await nextTrackedUserId("a", findAfter)).toBe("b");
    expect(await nextTrackedUserId("c", findAfter)).toBe("a");
  });

  it("stops when no account has tracked titles", async () => {
    expect(await nextTrackedUserId("a", async () => undefined)).toBeUndefined();
  });
});
