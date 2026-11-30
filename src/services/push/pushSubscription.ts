import { offlineAccount } from "../storage/offlineAccount";

export type PushCapability = "unsupported" | "denied" | "available" | "enabled";

const DEVICE_KEY = "banime:push-device:v1";
type PushDevice = { ownerId: string; endpoint: string };
let pendingDeviceWork: Promise<unknown> = Promise.resolve();

function withDeviceLock<T>(work: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request(DEVICE_KEY, work);
  const next = pendingDeviceWork.then(work, work);
  pendingDeviceWork = next.catch(() => undefined);
  return next;
}

function readDevice(): PushDevice | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(DEVICE_KEY) ?? "null") as PushDevice | null;
    if (typeof value?.ownerId === "string" && typeof value.endpoint === "string") return value;
  } catch { /* An unreadable binding is treated as detached. */ }
  return undefined;
}

async function registrationForDevice() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return undefined;
  return navigator.serviceWorker.getRegistration("/");
}

async function detachDevice(registration: ServiceWorkerRegistration, subscription?: PushSubscription | null) {
  try {
    await subscription?.unsubscribe();
  } finally {
    try { localStorage.removeItem(DEVICE_KEY); } catch { /* The subscription is independent of this marker. */ }
    const notifications = await registration.getNotifications();
    for (const notification of notifications) notification.close();
  }
}

function base64UrlToBytes(value: string) {
  const padded = `${value}${"=".repeat((4 - (value.length % 4)) % 4)}`
    .replaceAll("-", "+")
    .replaceAll("_", "/");
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function request<T>(method: "GET" | "PUT" | "DELETE", body?: unknown, expectedUserId?: string): Promise<T> {
  const response = await fetch("/api/push", {
    method,
    credentials: "same-origin",
    signal: AbortSignal.timeout(method === "DELETE" ? 5_000 : 15_000),
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(expectedUserId ? { "X-Banime-User": expectedUserId } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const value = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(value.error ?? "Push notifications could not be updated.");
  return value;
}

export async function getPushCapability(ownerId: string): Promise<PushCapability> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  const device = readDevice();
  return subscription && device?.ownerId === ownerId && device.endpoint === subscription.endpoint
    ? "enabled"
    : "available";
}

export async function enablePushNotifications(expectedUserId: string) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    throw new Error("This browser does not support push notifications.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted.");
  const registration = await navigator.serviceWorker.ready;
  await withDeviceLock(async () => {
    if (offlineAccount.get()?.id !== expectedUserId) throw new Error("The signed-in account changed. Please try again.");
    const existing = await registration.pushManager.getSubscription();
    const device = readDevice();
    if (existing && device?.ownerId === expectedUserId && device.endpoint === existing.endpoint) return;
    const { publicKey } = await request<{ publicKey: string }>("GET");
    if (!publicKey) throw new Error("Push notifications are not configured yet.");
    if (existing) await detachDevice(registration, existing);
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(publicKey)
    });
    try {
      await request("PUT", {
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime,
        keys: subscription.toJSON().keys
      }, expectedUserId);
      localStorage.setItem(DEVICE_KEY, JSON.stringify({
        ownerId: expectedUserId, endpoint: subscription.endpoint
      } satisfies PushDevice));
    } catch (error) {
      await detachDevice(registration, subscription);
      throw error;
    }
  });
}

export async function disablePushNotifications(expectedUserId: string) {
  await withDeviceLock(async () => {
    const registration = await registrationForDevice();
    if (!registration) return;
    const subscription = await registration.pushManager.getSubscription();
    const device = readDevice();
    if (offlineAccount.get()?.id !== expectedUserId || device?.ownerId !== expectedUserId ||
      (subscription && device.endpoint !== subscription.endpoint)) return;
    const results = await Promise.allSettled([
      detachDevice(registration, subscription),
      request("DELETE", { endpoint: device.endpoint }, expectedUserId)
    ]);
    for (const result of results) {
      if (result.status === "rejected") throw result.reason;
    }
  });
}

export async function reconcilePushDevice() {
  await withDeviceLock(async () => {
    const registration = await registrationForDevice();
    if (!registration) return;
    const subscription = await registration.pushManager.getSubscription();
    const device = readDevice();
    const ownerId = offlineAccount.get()?.id;
    if (ownerId && subscription && device?.ownerId === ownerId && device.endpoint === subscription.endpoint) return;
    await detachDevice(registration, subscription);
  });
}
