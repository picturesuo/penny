import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { resyncReads, retryFailedReads } from "../../plugins/reads/resync";

beforeAll(() => {
  vi.stubGlobal("window", {
    infinitary: { plugins: { db: { request: async () => ({}), onChange: () => () => {} } } },
  });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

/** The bug: a row changed while the link to a home on another computer was down stayed unseen until the next change. */
it("reads the tree again once the link to its home is back, and no more once it is let go", async () => {
  const { followStore } = await import("./reach");
  let reads = 0;
  const stop = followStore(() => {
    reads += 1;
  });
  expect(reads).toBe(1);
  resyncReads();
  expect(reads).toBe(2);
  retryFailedReads();
  expect(reads).toBe(3);
  stop();
  resyncReads();
  retryFailedReads();
  expect(reads).toBe(3);
});
