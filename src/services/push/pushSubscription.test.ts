import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  disablePushNotifications,
  enablePushNotifications,
  getPushCapability,
  reconcilePushDevice
} from "./pushSubscription";

const endpoint = "https://fcm.googleapis.com/fcm/send/test-device";
const storage = new Map<string, string>();
const close = vi.fn();
const fetchMock = vi.fn();
const unsubscribe = vi.fn();
const subscription = {
  endpoint,
  expirationTime: null,
  toJSON: () => ({ keys: { p256dh: "test-key", auth: "test-auth" } }),
  unsubscribe
};
let activeSubscription: typeof subscription | null;
const registration = {
  pushManager: {
    getSubscription: async () => activeSubscription,
    subscribe: async () => { activeSubscription = subscription; return subscription; }
  },
  getNotifications: async () => [{ close }]
};

function setAccount(id: string) {
  storage.set("banime:offline-account:v1", JSON.stringify({ id, favorites: {} }));
}

describe("account-bound push registration", () => {
  beforeEach(() => {
    storage.clear();
    activeSubscription = null;
    close.mockClear();
    unsubscribe.mockReset().mockImplementation(async () => {
      activeSubscription = null;
      return true;
    });
    fetchMock.mockReset().mockImplementation(async () => Response.json({ publicKey: "a2V5" }));
    vi.stubGlobal("navigator", {
      serviceWorker: { ready: Promise.resolve(registration), getRegistration: async () => registration }
    });
    const notification = { permission: "granted", requestPermission: async () => "granted" };
    vi.stubGlobal("Notification", notification);
    vi.stubGlobal("window", { PushManager: {}, Notification: notification });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key)
    });
    vi.stubGlobal("fetch", fetchMock);
    setAccount("user-a");
  });

  afterEach(() => vi.unstubAllGlobals());

  it("keeps the current account's registered device and detaches it on account change", async () => {
    await enablePushNotifications("user-a");
    await reconcilePushDevice();
    expect(unsubscribe).not.toHaveBeenCalled();
    await expect(getPushCapability("user-a")).resolves.toBe("enabled");

    setAccount("user-b");
    await reconcilePushDevice();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    await expect(getPushCapability("user-b")).resolves.toBe("available");
  });

  it("removes only the signed-in account's current device on sign-out", async () => {
    await enablePushNotifications("user-a");
    await disablePushNotifications("user-a");
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenLastCalledWith("/api/push", expect.objectContaining({
      method: "DELETE",
      headers: expect.objectContaining({ "X-Banime-User": "user-a" }),
      body: JSON.stringify({ endpoint })
    }));
  });

  it("detaches an old registration with no recorded owner", async () => {
    activeSubscription = subscription;
    await reconcilePushDevice();
    expect(unsubscribe).toHaveBeenCalledOnce();
    await expect(getPushCapability("user-a")).resolves.toBe("available");
  });
});
