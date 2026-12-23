# The idea tree tool's fields move to its guide

The first mate core read 22,219 tokens against its 21,820 budget: 399 over, 289 of them the `idea_tree` tool.
Three trims bring it to 21,760, 60 under its budget. Both budgets are unchanged, and a crewmate loses two sentences of the `tasks` tool it shares.

1. Infinitary's trim of tool text a wake, a guide or the core already says, whole (its own revision file, `trim-first-mate-tool-text-wakes-say.md`, marks each sentence): about 208 tokens.
2. Six of the eight wording cuts in Infinitary's trim after the start-direction text, word for word: about 95 tokens, marked below.
3. `idea_tree`, below: about 157 tokens.

`idea_tree` now serves its actions, `row`, `outline`, `choice` and one open `fields` object.
What each action takes lives in the Idea tree runbook's guide, which the tool's description says to read first; the tool checks `fields` and refuses each one that does not fit by name, with what passes, as `update_task`'s `hold` does.
A choice still needs its `kind`, and a merge, a payment, a sign-in and a public post are still refused.
The guide grows by about 114 tokens, read only when its moment comes.

Served sentences removed or altered (`node scripts/served-sentences.ts`) in `idea_tree`:

1. "read answers the outline with row ids."
   - Mark: moved to the guide: "read answers the outline with row ids; with row, only that row's branch."
2. "add writes an outline's rows under row."
   - Mark: moved to the guide: "add writes an outline's rows under row, from outline."
3. "set edits one row."
   - Mark: moved to the guide: "set edits one row, named by row; fields holds what changes: title, owner, source, options (a list) or cut (cut, or back to add it back)."
4. "undone marks a reversed choice undone."
   - Mark: moved to the guide: "undone marks a reversed choice undone; choice is its id."
5. `row`: "A row id"
   - Mark: moved to the guide, whose `read` line says the outline comes "with row ids" and whose other lines say which row each action takes.
6. `outline`: "add: one row a line"
   - Mark: moved to the guide: "add takes an outline: one row a line, two spaces a level".
7. `choice`: "undone: a choice id"
   - Mark: moved to the guide: "choice is its id."

The sentence that holds the four kinds a choice never is stays word for word: "choice records a choice the crew already made alone, for the captain to keep or reverse; never a merge, payment, sign-in or public post."

The eleven fields that were typed parameters (`title`, `owner`, `source`, `options`, `cut`, `what`, `why`, `undo`, `reach`, `kind` and `task`), with the values four of them take, are spelled in the guide's `set` and `choice` lines, which `tests/penny/runbook.test.ts` holds.

Served sentences removed or altered by the six wording cuts:

1. tool spawn_crewmate · direction
   - Before: The standing direction behind autonomy_ask, if any. While the merge decision use is on, autonomy_ask true takes one only as update_task's direction says, with direction_item; else autonomy_ask is only for the captain's own words for this task.
   - After: The standing direction behind autonomy_ask; while the merge decision use is on, only as update_task's direction says, with direction_item.
   - Mark: dropped "if any", since the field is optional, and "else autonomy_ask is only for the captain's own words for this task", a repeat: autonomy_ask's own text still says "Only when the user said in words".
2. tool spawn_crewmate · shape (ongoing)
   - Before: True for work continuing across turns until explicitly finished; routine personal-workspace turns commit without waking the first mate.
   - After: True for work continuing across turns until explicitly finished; its routine turns commit without waking you.
   - Mark: dropped "personal-workspace", since ongoing work is that kind of work.
3. tool update_task · direction
   - Before: While the merge decision use is on, autonomy on from a direction is taken only before the task starts, and only from a direction heard from the captain that lets a kind of work merge on its own, when this task is that kind from the start, such as a fix for a broken main or a held batch, or a file split. Leave a kind only the finished change can show, such as tests only, to the merge offer.
   - After: While the merge decision use is on, autonomy on from a direction is taken only before the task starts, from a direction heard from the captain that lets this task's kind merge on its own, such as a held batch's fix. A kind only the finished change shows, such as tests only, is the merge offer's.
   - Mark: dropped the examples "a fix for a broken main" and "a file split", and "from the start"; the direction's numbered item names the kind. The second sentence is kept in other words.
4. tool update_task · direction_item
   - Before: With direction: the number of its item naming this task's kind, such as 1.
   - After: The number of direction's item naming this task's kind.
   - Mark: dropped "such as 1".
5. tool install_plugin
   - Before: Runbooks carry guidance, HTML parts and pictures, not scripts.
   - Mark: dropped; the text still says "The host fetches, pins and checks it".
6. tool tasks, for the first mate and a crewmate
   - Before: Identical card bodies appear once. card alone reads one card.
   - Mark: dropped. The first describes how an answer is laid out. The second said what the `card` field takes, which only its name says now.

In the trim taken whole, `create_task`'s `doer` also loses words its own file marks kept: dropped "(start_now, the captain's Start, or blocked_by closing for when-ready)"; `start_policy` still says "when-ready starts when blocks/holds clear".

It stops at 60 tokens of room rather than the 90% target (19,638 tokens): what is left is Infinitary's text, which Infinitary trims, and a second wording of it here would meet every weekly merge.
Infinitary's own core read 21,736 when this was written, so the next weekly merge puts Penny's about 49 over again: `idea_tree` costs about 133 tokens and Infinitary leaves 84.
