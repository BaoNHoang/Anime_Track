import { useMemo, useState, type PropsWithChildren } from "react";
import type { Anime } from "../../domain/anime/types";
import { AnimePanelContext } from "./animePanelContext";
import { useCloudAuth } from "./useCloudAuth";

export function AnimePanelProvider({ children }: PropsWithChildren) {
  const { user } = useCloudAuth();
  const owner = user?.id;
  const [selection, setSelection] = useState<{ anime: Anime; owner?: string }>();
  const selectedAnime = selection?.owner === owner ? selection?.anime : undefined;
  const value = useMemo(
    () => ({
      selectedAnime,
      openAnime: (anime: Anime) => setSelection({ anime, owner }),
      closeAnime: () => setSelection(undefined)
    }),
    [owner, selectedAnime]
  );

  return (
    <AnimePanelContext.Provider value={value}>
      {children}
    </AnimePanelContext.Provider>
  );
}
