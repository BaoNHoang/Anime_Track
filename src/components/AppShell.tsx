import { lazy, Suspense } from "react";
import { LogIn, UserPlus, X } from "./OwnedIcons";
import { Link, Outlet } from "react-router-dom";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { Brand } from "./Brand";
import { HeaderSearch } from "./HeaderSearch";
import { HeaderShuffle } from "./HeaderShuffle";
import { Navigation } from "./Navigation";
import { useCloudAuth } from "../app/providers/useCloudAuth";
import { AuthPromptProvider } from "../app/providers/AuthPromptProvider";
import { SiteFooter } from "./SiteFooter";
import { UserMenu } from "./UserMenu";
import { useLocalProfile } from "../hooks/useLocalProfile";
import { HeaderAuthSkeleton } from "./LoadingState";
import { useOnline } from "../hooks/useOnline";
import { EpisodeUndoToast } from "./EpisodeUndoToast";
import { useAnimePanel } from "../app/providers/useAnimePanel";

const AnimeDetailPanel = lazy(() =>
  import("../features/anime/AnimeDetailPanel").then(({ AnimeDetailPanel }) => ({ default: AnimeDetailPanel }))
);

export function AppShell() {
  const { selectedAnime, closeAnime } = useAnimePanel();
  const online = useOnline();
  const { configured, initialized, user } = useCloudAuth();
  const { profile: localProfile } = useLocalProfile();

  return (
    <AuthPromptProvider>
      <div className="app-shell">
        <AmbientBackdrop />
        <div className="app-main">
          <header className="topbar">
            <Brand />
            <Navigation variant="header" />
            <HeaderSearch />
            <div className="topbar__actions">
              <HeaderShuffle />
              {initialized && user ? (
                <UserMenu user={user} />
              ) : initialized && !configured ? (
                <UserMenu localProfile={localProfile} />
              ) : initialized ? (
                <div className="topbar-auth" aria-label="Account access">
                  <Link to="/account?mode=sign_in">
                    <LogIn size={16} /> Log in
                  </Link>
                  <Link className="topbar-auth__primary" to="/account?mode=sign_up">
                    <UserPlus size={16} /> Sign up
                  </Link>
                </div>
              ) : (
                <HeaderAuthSkeleton />
              )}
            </div>
          </header>
          <main className="page">
            {!online && <p role="status">Offline — using saved data. Library edits will sync when you reconnect to the same account.</p>}
            <Outlet />
          </main>
          <SiteFooter />
        </div>

        <div className="mobile-nav">
          <Navigation variant="mobile" />
        </div>
        {selectedAnime && (
          <Suspense fallback={
            <div className="panel-layer">
              <button className="panel-backdrop" onClick={closeAnime} aria-label="Close anime details" />
              <aside className="detail-panel" role="dialog" aria-modal="true" aria-labelledby="detail-loading-title">
                <button className="detail-panel__close" onClick={closeAnime} aria-label="Close">
                  <X size={20} />
                </button>
                <p className="detail-panel__loading" id="detail-loading-title" role="status">Opening anime details…</p>
              </aside>
            </div>
          }>
            <AnimeDetailPanel key={user?.id ?? "local"} />
          </Suspense>
        )}
        {!selectedAnime && <EpisodeUndoToast />}
      </div>
    </AuthPromptProvider>
  );
}
