import type { AccountUser } from "../account/accountApi";
const KEY = "banime:offline-account:v1";

function storedAccount(value: string | null): AccountUser | undefined {
  try {
    const account = JSON.parse(value ?? "null") as AccountUser | null;
    return account && typeof account.id === "string" && account.favorites ? account : undefined;
  } catch { return undefined; }
}

// Display/cache identity only. Server cookies still authorize every API request.
export const offlineAccount = {
  get(): AccountUser | undefined {
    try {
      return storedAccount(localStorage.getItem(KEY));
    } catch { return undefined; }
  },
  ownerChanged(event: StorageEvent) {
    return event.key === null || (event.key === KEY &&
      storedAccount(event.oldValue)?.id !== storedAccount(event.newValue)?.id);
  },
  save(user?: AccountUser) {
    try {
      if (user) localStorage.setItem(KEY, JSON.stringify(user));
      else localStorage.removeItem(KEY);
    } catch { /* Account access does not depend on local storage. */ }
  }
};
