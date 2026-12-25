/**
 * The inherited test files that read Infinitary's own home: its cube face, crew
 * figures, welcome, first-launch choices or the Dark look it starts in. Penny draws its own home instead
 * (penny/README.md, "Penny's own home"), so each file here opens the app on
 * Infinitary's, whose code Penny keeps for the weekly pull. A pulled test that
 * reads that home is added here, never rewritten.
 */
const INFINITARY_STAGE_FILES: ReadonlySet<string> = new Set([
  // Journeys (tests/e2e).
  "agent-hover-sidebar.spec.ts",
  "batch-gate.spec.ts",
  "bedrock-provider.spec.ts",
  "character-cinch.spec.ts",
  "codex-browser-opener.spec.ts",
  "color-themes.spec.ts",
  "computer-clusters.spec.ts",
  "connection-language.spec.ts",
  "copilot-sign-in.spec.ts",
  "crew-board-delta.spec.ts",
  "crew-camera-cursor.spec.ts",
  "crew-camera-keys.spec.ts",
  "crew-fixed-stars.spec.ts",
  "crew-hover.spec.ts",
  "crew-model-labels.spec.ts",
  "crew-orbit.spec.ts",
  "custom-api.spec.ts",
  "custom-context-compaction.spec.ts",
  "custom-token-command.spec.ts",
  "filed-task-model.spec.ts",
  "first-crewmate-note.spec.ts",
  "first-launch.spec.ts",
  "join-by-address.spec.ts",
  "large-fleet.spec.ts",
  "last-turn.spec.ts",
  "managed-task-browser.spec.ts",
  "now-panel.spec.ts",
  "opencode-go.spec.ts",
  "openrouter-crew.spec.ts",
  "paired-window-settings.spec.ts",
  "panel-settings-change.spec.ts",
  "phase1-shell.spec.ts",
  "preferences.spec.ts",
  "program-constellation.spec.ts",
  "project-focus.spec.ts",
  "run-window.spec.ts",
  "sharing.spec.ts",
  "still-character.spec.ts",
  "task-record-stack.spec.ts",
  "task-wait-reason.spec.ts",
  "waiting-crewmate.spec.ts",
  "work-posture.spec.ts",
  // The browser layer (tests/browser).
  "character-supernova.test.tsx",
  "character-warp.test.tsx",
  "crew-galaxy-hover.test.tsx",
  "crew-link-back.test.tsx",
  "crew-planes.test.tsx",
  "crew-summary-tags.test.tsx",
  "crew-under-rail.test.tsx",
  "figures-pause.test.tsx",
  "first-launch-choices.test.tsx",
  "first-launch-connecting.test.tsx",
  "first-launch.test.tsx",
  "join-nearby.test.tsx",
  "join-set-up-kept.test.tsx",
  "join-set-up-starting.test.tsx",
  "join-set-up-stays.test.tsx",
  "join-set-up-welcomed.test.tsx",
  "join-set-up-windows.test.tsx",
  "join-set-up.test.tsx",
  "last-card-fidget.test.tsx",
  "project-focus-still-click.test.tsx",
  "stage-greeting.test.tsx",
  "typing-stage.test.tsx",
  "welcome-set-up-there-leave.test.tsx",
  "welcome-set-up-there.test.tsx",
]);

/** Whether the test file at this path reads Infinitary's own home. */
export function readsInfinitaryStage(file: string): boolean {
  return INFINITARY_STAGE_FILES.has(file.split(/[\\/]/).at(-1) ?? "");
}
