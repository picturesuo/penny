import { PRESSES_KEY, TOP_KEY, VIEW_KEY } from "../../resources/runbooks/penny-tree/panel/model";
import type { PersonalStore } from "../../src/core/personal/personalStore";
import {
  type RunbookManifest,
  type RunbookView,
  runbookPanelSlice,
} from "../../src/shared/runbooks";
import { IDEA_TREE_PANEL, IDEA_TREE_RUNBOOK } from "./ideaTree";

/** The Idea tree runbook's one panel folder, which a copy of it keeps. */
const PANEL_FOLDER = "panel";

/**
 * Where a runbook's panel keeps its saved data. A person's own copy of the
 * Idea tree runbook keeps its trees where the built-in does, so turning on
 * either shows them all (docs/idea-tree.md, "Saved data"). A runbook added
 * from elsewhere that replaces the built-in is somebody else's work: it keeps
 * a place of its own and never reads the person's trees.
 */
export function panelSlice(
  source: RunbookView["source"],
  manifest: Pick<RunbookManifest, "id" | "replaces">,
  folder: string,
): string {
  return source === "personal" && manifest.replaces === IDEA_TREE_RUNBOOK && folder === PANEL_FOLDER
    ? IDEA_TREE_PANEL
    : runbookPanelSlice(manifest.id, folder);
}

/**
 * Brings the trees each copy saved in a place of its own, as copies once did,
 * in with the built-in's: at the start, and at each change to the runbooks,
 * since a copy whose folder is gone or broken now may be made whole later.
 */
export function gatherCopiedTrees(
  store: PersonalStore,
  runbooks: {
    list(options: { kept: true }): readonly RunbookView[];
    subscribe(listener: () => void): unknown;
  },
): void {
  const gather = () => {
    for (const { id, source, panels } of runbooks.list({ kept: true }))
      if (source === "personal" && panels?.some((panel) => panel.id === IDEA_TREE_PANEL))
        gatherTrees(store, runbookPanelSlice(id, PANEL_FOLDER));
  };
  gather();
  runbooks.subscribe(gather);
}

/**
 * Moves one place's trees in with the built-in's. The tree a card opens on,
 * the row selected in it and the presses U takes back belong together, so all
 * three come from whichever place a card was open on last.
 */
export function gatherTrees(store: PersonalStore, from: string): void {
  const lastOpen = (slice: string) => store.list(slice, VIEW_KEY)[0]?.updatedAt ?? 0;
  const older = lastOpen(from) > lastOpen(IDEA_TREE_PANEL) ? IDEA_TREE_PANEL : from;
  for (const key of [TOP_KEY, VIEW_KEY, PRESSES_KEY]) store.delete(older, key);
  store.moveSlice(from, IDEA_TREE_PANEL);
}
