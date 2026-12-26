// What Penny says differently from Infinitary's help pages. Infinitary's words change with each
// weekly pull: an edit whose words are gone stops the build, so a page never says something untrue by silence.

/** Infinitary's pages Penny leaves out: they need its downloads, its store apps or its releases. */
export const LEFT_OUT: readonly string[] = [
  "a-computer-with-no-screen",
  "iphone-and-ipad",
  "what-leaves-your-computer",
  "whats-new",
];

/** Where a link to a page Penny renamed goes instead. */
export const MOVED: Record<string, string> = { "what-leaves-your-computer": "privacy" };

/** Sections that Penny's privacy page names differently. */
export const MOVED_SECTIONS: Record<string, string> = {
  "diagnostics-the-one-switch-that-sends-to-us": "diagnostics-sends-nothing",
};

const PHONES_ALSO = " and [iPhone and iPad](/iphone-and-ipad/)";
const COMPUTERS = "[Your other computers](/your-other-computers/)";

/** Each page's edits, as [Infinitary's words, Penny's words], in Infinitary's own spelling; the rename runs after them. */
export const EDITS: Record<string, readonly (readonly [string, string])[]> = {
  "from-firstmate": [
    [
      "Press **Move my projects over** under the first-launch starters, press **Migrate a kunchenguid/firstmate setup** in",
      "Press **Migrate a kunchenguid/firstmate setup** in",
    ],
  ],
  glossary: [
    [
      "The one switch that sends anything to us: anonymous usage events, with no text you wrote, no names and no paths.",
      "A switch for anonymous usage events. Infinitary has nowhere to send them, so they never leave your computer.",
    ],
    [
      "The one you talk to in Infinitary, drawn in the middle of the window.",
      "The one you talk to in Infinitary.",
    ],
  ],
  "the-first-mate": [
    ["It is drawn in the middle of the window, and it runs your crew.", "It runs your crew."],
    [" ([iPhone and iPad](/iphone-and-ipad/#talk-to-your-first-mate))", ""],
    [`${COMPUTERS}${PHONES_ALSO}`, COMPUTERS],
  ],
  panels: [
    [
      "in your phone's own viewer instead, as [a card's files](/iphone-and-ipad/#open-a-cards-files) do.",
      "in your phone's own viewer instead.",
    ],
  ],
  projects: [
    [
      "To see where one project's work runs without focusing, point at a crewmate in the middle of the window, or tap it on your phone.\nWhile its summary is open, every crewmate of another project dims to a quarter of its light, on every computer, and nobody moves.\nClose the summary and the light goes back.\n\n",
      "",
    ],
  ],
  runbooks: [
    [
      "- **Common workflows**: how",
      "- **Idea tree**: breaks what you are building into a tree of smaller rows.\n  See [The idea tree](/idea-tree/).\n- **Common workflows**: how",
    ],
  ],
  settings: [
    [`${COMPUTERS}, [iPhone and iPad](/iphone-and-ipad/)`, COMPUTERS],
    [
      "a line on what the update check tells us whatever that switch says, and **What would leave this computer**.\n  **Privacy policy** opens our privacy policy, which is in English, in your browser; the phone's Settings → **This phone** → **About** has it too.",
      "which in Infinitary sends nothing anywhere, a line on update checks, and **What would leave this computer**.\n  **Privacy policy** opens the [Privacy](/privacy/) page in your browser; the phone's Settings → **This phone** → **About** has it too.",
    ],
    [
      "- **Crew labels** chooses what each crewmate's label in the crew animation shows: **Model**, **Task key**, **Short title**, the default, which names its task in a few words, or **Off**.\n  Labels show while one orbit holds 12 crew or fewer, and pointing at a crewmate still opens its summary.\n- **Group crew animation** seats the crew in the crew animation **By computer**, the default, **By project**, each project's crew together whichever computer runs them, or with **No grouping**, every crewmate around your first mate.\n  It is set on this computer only, so your other computers and phones keep their own choice.\n  It shows once you have two projects or more or a second computer that runs work, and command search and your first mate can change it too.\n",
      "- **Crew labels** and **Group crew animation** are for the crew animation, which Infinitary's window does not draw.\n",
    ],
    [
      "- **Theme** is **Dark**, **Light**, or one of thirteen themes",
      "- **Theme** is **Dark**, **Light**, or one of fourteen themes, with **Penny** as the default, the others",
    ],
  ],
  "share-a-card": [
    [
      "There are no accounts and no permissions: the link is the access.\n\nSharing works in alpha and stable builds from 0.8.20.",
      "There are no accounts and no permissions: the link is the access.\n\nInfinitary Labs, whose app Infinitary is built on, runs the service that keeps shared cards.",
    ],
    ["## Sealed so we cannot read it", "## Sealed so the service cannot read it"],
  ],
  troubleshooting: [
    [
      'When no window opens at all, quit Infinitary and run this in a terminal:\n\n```sh\ninfinitary reset\n```\n\nOn a Mac, type `/Applications/Infinitary.app/Contents/MacOS/Infinitary` in place of `infinitary`, and for an AppImage, type the file\'s path.\nYour computer confirms it is you, and the command answers "Infinitary is reset. It opens on the welcome screen next time."\nWhile Infinitary is open on that computer, or when you do not confirm, the command says that nothing was reset.',
      "When no window opens at all, quit Infinitary and move [its folder](/update-and-remove/#remove-penny) somewhere else.\nInfinitary then opens as if just installed, and your saved work is still in the folder you moved.",
    ],
    ["### Reset from a terminal", "### When no window opens"],
    [
      '"Infinitary would like to access data from other apps."',
      '"Penny for your thoughts would like to access data from other apps."',
    ],
  ],
  "your-first-task": [
    [
      "While it works, it orbits your first mate in the middle of the window.\nWith more than 48 crewmates, their two orbits unwind into a slowly turning galaxy.\nWith more than 96, the galaxy becomes a slowly turning web of points of light, each crewmate linked to its nearest neighbours from the same project.\nShort lines",
      "Short lines",
    ],
    [
      "To see more, open the task from Tasks, or rest the pointer on the crewmate.",
      "To see more, open the task from Tasks.",
    ],
  ],
  "your-other-computers": [
    [
      "Your first mate lives on one computer.\nIts tasks,",
      "Infinitary has [no published builds yet](/install/#what-waits-for-the-first-download), so it cannot send itself to another computer.\nUntil it can, build it on each computer and add them with a link.\n\nYour first mate lives on one computer.\nIts tasks,",
    ],
    ["The package and the `infinitary` command stay", "The package and its command stay"],
    [
      `See also [iPhone and iPad](/iphone-and-ipad/) and [Troubleshooting](/troubleshooting/).`,
      "See also [Troubleshooting](/troubleshooting/).",
    ],
  ],
};
