import type * as UserDataFolders from "../../src/shared/userDataFolders";

/**
 * `@shared/userDataFolders` as Infinitary has it, for the tests of its one-time
 * move: an `inf` app moves Firstmate 3000's folder of its flavor. Penny's own
 * names none, so its move never wakes (tests/penny/besideInfinitary.test.ts).
 */
export function withInfinitaryOlderFolders(real: typeof UserDataFolders): typeof UserDataFolders {
  return {
    ...real,
    olderUserDataFolders: (spelling, flavor) =>
      spelling === "inf" ? [real.userDataFolderOf("fm", flavor)] : [],
  };
}
