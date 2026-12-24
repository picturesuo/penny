# The idea tree tool takes an action and one fields object

`idea_tree` cost the first mate's fixed prompt 133 tokens (532 characters) and costs 79 (316 characters); the core reads 21,706 against its 21,820 budget, which is unchanged.
A call is now an `action` and one open `fields` object that holds everything the action takes, `row`, `outline` and `choice` included.
The Idea tree runbook's guide, which the description says to read first, names the five actions and what each takes, and gains about 33 tokens, read only when its moment comes.
It names a call as `idea_tree` with an action, never `idea_tree read`: a first mate served commands reads the tool's name as its command, which refuses a bare action word.
Infinitary's own core reads 22,089 tokens at its `7190df1b7`, 269 over the budget before any Penny text.
Worked out from the two readings, not run as a merge, the next weekly merge brings Penny's to about 22,168, 348 over, so this cut alone does not keep the check passing; the room is Infinitary's text to give back.
The tool checks `fields` for each action and refuses each one that does not fit by name, and a missing or unknown action with the five that pass.

Served text removed or altered (`node scripts/served-sentences.ts`), all in `idea_tree`:

1. "The captain's idea tree; read its guide first."
   - After: "Read its guide first."
   - Mark: moved "The captain's idea tree" to the guide, which opens "The captain's idea tree breaks what they are building into smaller and smaller rows"; the tool's name still says what it is.
2. `action`: required, one of read, add, set, choice, undone
   - After: a string.
   - Mark: moved to the guide: "Call idea_tree with an action and, in fields, everything that action takes, row, outline and choice included", over one line for each action.
3. `row`, `outline` and `choice`: strings of their own
   - After: inside `fields`.
   - Mark: moved to the guide, whose line for each action names the ones it takes.

The sentence that holds the four kinds a choice never is stays word for word: "choice records a choice the crew already made alone, for the captain to keep or reverse; never a merge, payment, sign-in or public post."
