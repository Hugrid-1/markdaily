import { createContext, useContext, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import type { App } from "obsidian";
import type { WorkspaceLeaf } from "obsidian";
import type { AppSnapshot } from "../../types";
import type { AppStore } from "../../data/store";
import { AppShell } from "./AppShell";
import { ErrorBoundary } from "./ErrorBoundary";

export interface DjpContextValue {
  app: App;
  store: AppStore;
  leaf?: WorkspaceLeaf;
}

const DjpContext = createContext<DjpContextValue | null>(null);

export function useDjpContext(): DjpContextValue {
  const value = useContext(DjpContext);
  if (!value) {
    throw new Error("Daily Journal Pro context is unavailable");
  }
  return value;
}

export function useAppSnapshot(): AppSnapshot {
  const { store } = useDjpContext();
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

export function DjpProvider({
  value,
  children,
  title,
}: {
  value: DjpContextValue;
  children?: ReactNode;
  title?: string;
}): ReactNode {
  const snapshot = useSyncExternalStore(
    value.store.subscribe,
    value.store.getSnapshot,
    value.store.getSnapshot,
  );

  return (
    <DjpContext.Provider value={value}>
      <AppShell snapshot={snapshot}>
        <ErrorBoundary title={title}>{children}</ErrorBoundary>
      </AppShell>
    </DjpContext.Provider>
  );
}
