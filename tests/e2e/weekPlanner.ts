/**
 * The words of the week planner for small shops that the idea tree's journeys
 * build: apart from the scenarios, so a fixture can read them too
 * (docs/testing.md, "A journey's own scenarios").
 */

export const PLANNER = {
  world: "A small shop plans its week in ten minutes",
  secret: "Plans fail at the hand-off, not at the planning",
  who: "Shop owners with three to ten staff",
  week: "See the whole week on one screen",
  tablet: "Works on the shop tablet",
  board: "Week board",
  drag: "Drag a shift to another day",
  colour: "Colour by person",
  print: "Print view",
  /** The ten parts the first mate wrote as already cut, so the add-back meter starts at 0 of 10. */
  cut: [
    "Monthly calendar",
    "Gantt chart",
    "Time tracking",
    "Budget report",
    "Team chat",
    "File storage",
    "Invoicing",
    "Payroll export",
    "Holiday planner",
    "Custom themes",
  ],
} as const;

/** The owner and source the first mate gives the need it has a reason for. */
export const WEEK_REASON = {
  owner: "Dana",
  source: "interview, Dec 3: I plan on paper, because no screen shows me the whole week",
} as const;

export const PLANNER_OUTLINE = [
  `World: ${PLANNER.world}`,
  `  Secret: ${PLANNER.secret}  [you · kickoff call]`,
  `    Who: ${PLANNER.who}  [you · kickoff call]`,
  `      Need: ${PLANNER.week}  [${WEEK_REASON.owner} · ${WEEK_REASON.source}]`,
  `        Part: ${PLANNER.board}`,
  `          Piece: ${PLANNER.drag}`,
  `          Piece: ${PLANNER.colour}`,
  `        Part: ${PLANNER.print}`,
  ...PLANNER.cut.map((title) => `        x Part: ${title}`),
  `      Need: ${PLANNER.tablet}`,
].join("\n");

/** The five options the first mate gives the Week board row. */
export const BOARD_OPTIONS = [
  "Swap two shifts",
  "Copy last week",
  "Assign by tapping",
  "Lock a day",
  "Show open shifts first",
] as const;

/** The three choices, in the order the first mate records them; their rank is hard-everyone, medium-contributors, easy-you. */
export const CHOICES = {
  storage: {
    on: PLANNER.board,
    what: "Shifts are saved one row a shift",
    why: "A week of 60 shifts loads in one read",
    undo: "easy",
    reach: "you",
  },
  print: {
    on: PLANNER.print,
    what: "Printing goes through the system dialog",
    why: "No printer set-up for the shop to learn",
    undo: "hard",
    reach: "everyone",
  },
  colours: {
    on: PLANNER.colour,
    what: "Eight fixed colours, one a person",
    why: "A shop of ten never needs a ninth at once",
    undo: "medium",
    reach: "contributors",
  },
} as const;
