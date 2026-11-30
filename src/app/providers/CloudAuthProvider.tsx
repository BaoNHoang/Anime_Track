import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren
} from "react";
import {
  accountApi,
  type AccountUser
} from "../../services/account/accountApi";
import {
  CloudAuthContext,
  type AuthActionResult,
  type CloudAuthContextValue
} from "./cloudAuthContext";
import { accountSessionHint } from "../../services/storage/accountSessionHint";
import { offlineAccount } from "../../services/storage/offlineAccount";
import { disablePushNotifications, reconcilePushDevice } from "../../services/push/pushSubscription";
import type { ScoreScale, ScoreStep } from "../../domain/tracker/score";

const accountAuthEnabled =
  import.meta.env.VITE_ACCOUNT_AUTH_ENABLED === "true";
const passkeyAuthEnabled =
  accountAuthEnabled && import.meta.env.VITE_PASSKEY_AUTH_ENABLED === "true";

export function CloudAuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AccountUser>();
  const [initialized, setInitialized] = useState(!accountAuthEnabled);
  const [likelyAuthenticated, setLikelyAuthenticated] = useState(() =>
    accountAuthEnabled ? accountSessionHint.get() : true
  );
  const authVersion = useRef(0);
  const sessionRequestId = useRef(0);
  const sessionOwner = useRef<string | undefined>(undefined);
  const userId = user?.id;
  const account = useMemo(() => accountApi.forUser(userId), [userId]);

  const applySession = useCallback((nextUser?: AccountUser) => {
    if (sessionOwner.current !== nextUser?.id) authVersion.current += 1;
    sessionOwner.current = nextUser?.id;
    setUser(nextUser);
    offlineAccount.save(nextUser);
    accountSessionHint.save(Boolean(nextUser));
    setLikelyAuthenticated(Boolean(nextUser));
    void reconcilePushDevice().catch(() => undefined);
  }, []);

  const refresh = useCallback(() => {
    const id = ++sessionRequestId.current;
    const version = authVersion.current;
    void accountApi.session().then((result) => {
      if (id !== sessionRequestId.current || version !== authVersion.current) return;
      if (!result.error) applySession(result.user ?? undefined);
      else if (!navigator.onLine) {
        const cached = offlineAccount.get();
        sessionOwner.current = cached?.id;
        setUser(cached);
        void reconcilePushDevice().catch(() => undefined);
      }
      setInitialized(true);
    });
  }, [applySession]);

  useEffect(() => {
    if (!accountAuthEnabled) return;
    const onStorage = (event: StorageEvent) => {
      if (!offlineAccount.ownerChanged(event)) return;
      authVersion.current += 1;
      sessionOwner.current = undefined;
      setUser(undefined);
      setInitialized(false);
      void reconcilePushDevice().catch(() => undefined);
      refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      sessionRequestId.current += 1;
      window.removeEventListener("online", refresh);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const run = useCallback(
    async (
      operation: () => Promise<{
        error?: string;
        message?: string;
        user?: AccountUser | null;
      }>
    ): Promise<AuthActionResult> => {
      const version = authVersion.current;
      const result = await operation();
      if (result.user !== undefined) {
        if (version === authVersion.current) {
          applySession(result.user ?? undefined);
          setInitialized(true);
        } else {
          refresh();
        }
      }
      return { error: result.error, message: result.message };
    },
    [applySession, refresh]
  );

  const signIn = useCallback(
    (identifier: string, password: string) =>
      run(() => accountApi.signIn(identifier, password)),
    [run]
  );

  const signUp = useCallback(
    (email: string, username: string, password: string) =>
      run(() => accountApi.signUp(email, username, password)),
    [run]
  );

  const verifyEmail = useCallback(
    (email: string, code: string) =>
      run(() => accountApi.verifyEmail(email, code)),
    [run]
  );

  const resendVerification = useCallback(
    (email: string) => run(() => accountApi.resendVerification(email)),
    [run]
  );

  const requestPasswordReset = useCallback(
    (email: string) =>
      run(() => accountApi.requestPasswordReset(email)),
    [run]
  );

  const resetPassword = useCallback(
    (email: string, code: string, password: string) =>
      run(() => accountApi.resetPassword(email, code, password)),
    [run]
  );

  const signInWithPasskey = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const start = await accountApi.startPasskeySignIn();
      if (start.error || !start.challengeId || !start.options) {
        return { error: start.error ?? "Passkey sign-in could not start." };
      }
      const { getPasskeyCredential } = await import(
        "../../services/account/passkeys"
      );
      const challengeId = start.challengeId;
      const credential = await getPasskeyCredential(start.options);
      return run(() =>
        accountApi.verifyPasskeySignIn(challengeId, credential)
      );
    } catch (error) {
      return {
        error: error instanceof Error
          ? error.message
          : "Passkey sign-in could not be completed."
      };
    }
  }, [run]);

  const addPasskey = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const start = await account.startPasskeyRegistration();
      if (start.error || !start.challengeId || !start.options) {
        return { error: start.error ?? "Passkey registration could not start." };
      }
      const { createPasskeyCredential } = await import(
        "../../services/account/passkeys"
      );
      const credential = await createPasskeyCredential(start.options);
      const result = await account.verifyPasskeyRegistration(
        start.challengeId,
        credential
      );
      return { error: result.error, message: result.message };
    } catch (error) {
      return {
        error: error instanceof Error
          ? error.message
          : "Passkey registration could not be completed."
      };
    }
  }, [account]);

  const listPasskeys = useCallback(async () => {
    const result = await account.listPasskeys();
    return { error: result.error, passkeys: result.passkeys ?? [] };
  }, [account]);

  const removePasskey = useCallback(
    async (passkeyId: string): Promise<AuthActionResult> => {
      const result = await account.deletePasskey(passkeyId);
      return { error: result.error, message: result.message };
    },
    [account]
  );

  const signOutOtherSessions = useCallback(async (): Promise<AuthActionResult> => {
    const result = await account.signOutOtherSessions();
    return { error: result.error, message: result.message };
  }, [account]);

  const updateUsername = useCallback(
    (username: string) => run(() => account.updateUsername(username)),
    [account, run]
  );

  const updateAvatar = useCallback(
    (avatarId: string) => run(() => account.updateAvatar(avatarId)),
    [account, run]
  );

  const updateBanner = useCallback(
    (bannerId: string) => run(() => account.updateBanner(bannerId)),
    [account, run]
  );

  const uploadProfileMedia = useCallback(
    (kind: "avatar" | "banner", dataUrl: string) =>
      run(() => account.uploadProfileMedia(kind, dataUrl)),
    [account, run]
  );

  const updateScoringPreferences = useCallback(
    (scoreStep: ScoreStep, scoreScale: ScoreScale) =>
      run(() => account.updateScoringPreferences(scoreStep, scoreScale)),
    [account, run]
  );

  const updateFavorites = useCallback(
    (favorites: import("../../domain/account/favorites").ProfileFavorites) =>
      run(() => account.updateFavorites(favorites)),
    [account, run]
  );

  const deleteAccount = useCallback(
    async (confirmation: string): Promise<AuthActionResult> => {
      const version = authVersion.current;
      const result = await account.deleteAccount(confirmation);
      if (!result.error && version === authVersion.current) applySession();
      return { error: result.error, message: result.message };
    },
    [account, applySession]
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    const version = authVersion.current;
    if (userId) await disablePushNotifications(userId).catch(() => undefined);
    const result = await account.signOut();
    if (!result.error && version === authVersion.current) applySession();
    return { error: result.error, message: result.message };
  }, [account, applySession, userId]);

  const signInWithGoogle = useCallback(() => {
    window.location.assign("/api/auth/google");
  }, []);

  const value = useMemo<CloudAuthContextValue>(
    () => ({
      configured: accountAuthEnabled,
      passkeysEnabled: passkeyAuthEnabled,
      initialized,
      likelyAuthenticated,
      user,
      signIn,
      signUp,
      verifyEmail,
      resendVerification,
      requestPasswordReset,
      resetPassword,
      signInWithPasskey,
      addPasskey,
      listPasskeys,
      removePasskey,
      signOutOtherSessions,
      updateUsername,
      updateAvatar,
      updateBanner,
      uploadProfileMedia,
      updateScoringPreferences,
      updateFavorites,
      deleteAccount,
      signInWithGoogle,
      signOut
    }),
    [
      initialized,
      likelyAuthenticated,
      requestPasswordReset,
      resetPassword,
      signInWithPasskey,
      addPasskey,
      listPasskeys,
      removePasskey,
      signOutOtherSessions,
      updateUsername,
      updateAvatar,
      updateBanner,
      uploadProfileMedia,
      updateScoringPreferences,
      updateFavorites,
      deleteAccount,
      signIn,
      signInWithGoogle,
      signOut,
      signUp,
      user,
      verifyEmail,
      resendVerification
    ]
  );

  return (
    <CloudAuthContext.Provider value={value}>
      {children}
    </CloudAuthContext.Provider>
  );
}
