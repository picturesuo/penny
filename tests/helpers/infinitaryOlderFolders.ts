import * as userDataFolders from "@shared/userDataFolders";
import { beforeAll, vi } from "vitest";

/**
 * Infinitary's own older folders, for the tests of its one-time move: an `inf`
 * app moves Firstmate 3000's folder of its flavor. Penny's own names none, so
 * its move never wakes (tests/penny/besideInfinitary.test.ts).
 */
export function withInfinitaryOlderFolders(): void {
  beforeAll(() => {
    const spy = vi
      .spyOn(userDataFolders, "olderUserDataFolders")
      .mockImplementation((spelling, flavor) =>
        spelling === "inf" ? [userDataFolders.userDataFolderOf("fm", flavor)] : [],
      );
    return () => spy.mockRestore();
  });
}
