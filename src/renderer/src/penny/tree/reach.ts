import type { PanelStore } from "@shared/personal/contracts";
import type { ReadName, ReadResult } from "@shared/reads";
import { IDEA_TREE_PANEL } from "../../../../../penny/tree/model";
import { appReadExecutor } from "../../plugins/reads/appExecutor";
import { onResync, onRetryFailed } from "../../plugins/reads/resync";

/** What the idea tree's window reads and writes: its own slice of the panel store, and the task board. */

const { request, onChange } = window.infinitary.plugins.db;
const extensionId = IDEA_TREE_PANEL;

export const treeStore: PanelStore = {
  get: async (key) => (await request({ op: "get", extensionId, key })).value,
  set: async (key, value) => void (await request({ op: "set", extensionId, key, value })),
  delete: async (key) => void (await request({ op: "delete", extensionId, key })),
  list: async (prefix) => (await request({ op: "list", extensionId, prefix })).entries ?? [],
  subscribe: (listener) =>
    onChange((change) => {
      if (change.extensionId === extensionId) listener(change.key);
    }),
};

/**
 * Reads the store now, at each change `heard` names, and once the link to a
 * home on another computer is back, since changes made meanwhile are never told.
 */
export function followStore(read: () => void, heard = (_key: string) => true): () => void {
  read();
  const stops = [
    treeStore.subscribe((key) => {
      if (heard(key)) read();
    }),
    onResync(() => read()),
    onRetryFailed(() => read()),
  ];
  return () => {
    for (const stop of stops) stop();
  };
}

/** Follows one read of the app's own, as a panel's page does; a read that fails is asked again by the app. */
export function followRead<N extends ReadName>(
  name: N,
  args: object,
  onValue: (value: ReadResult<N>) => void,
): () => void {
  return appReadExecutor().subscribe(name, args, {
    onValue: (value) => onValue(value as ReadResult<N>),
    onError: () => {},
  });
}
