# The idea tree

The idea tree is Penny's own front end (`STRATEGY.md`, "The idea tree"): what a person is building, broken into smaller and smaller rows, drawn whole as one tree in the middle of the window.
It is the Idea tree runbook (`resources/runbooks/penny-tree/`), a built-in runbook that is on in a fresh install and switched in Settings, Runbooks.
While it is off, its window, its command's use and its guidance are gone, and the tree it saved stays.

## Where its parts live

| Part | Where |
| --- | --- |
| The runbook: its manifest, the first mate's guide and the crew's section | `resources/runbooks/penny-tree/` |
| The window: its picture, the place to read, its keys and presses | `src/renderer/src/penny/tree/` |
| The tree's rules, shared by the window and the core | `penny/tree/model.ts` |
| Where each row is drawn | `penny/tree/layout.ts` |
| The outline text and what the first mate may write | `penny/tree/outline.ts`, `penny/tree/ideaTree.ts` |
| The first mate's `idea_tree` tool | `penny/tree/ideaTreeTool.ts` |
| Telling the first mate a Piece was asked to become a task | `penny/tree/pieceTask.ts` |
| Where a copy of the runbook keeps its trees | `penny/tree/copiedTrees.ts` |
| The search of what feels off, and the index behind it | `penny/vault/` |
| Unit tests | `tests/penny/` |
| The journeys | `tests/e2e/idea-tree.spec.ts`, `tests/e2e/idea-tree-arrival.spec.ts`, `tests/e2e/idea-tree-kept.spec.ts`, `tests/e2e/idea-tree-feels-off.spec.ts` |

Infinitary's own files name the idea tree only where a list or a hook has to: `penny/README.md`, "The weekly pull from Infinitary", lists them.

## The tree

A row is a level, a title, and where it came from.
The levels run top down: World, Secret, Who, Need, Part and Piece.
A row's own rows take the next level down, and a Piece breaks into Pieces.
A tree has one World row at its top, and that row says whose tree it is ("The trees").
A Need names its owner and its source; one with no source reads "why: missing" until the first mate finds the reason.
The source says where the need was said and then why, in that person's own words: `Dec 9 call: any longer and nobody will do it`.
A Need the captain gives for someone who has not said it themselves names both as its owner, such as `you, for Marcus`.
A Need that only limits the rest, such as costing nothing to run, is a leaf and no task: it has no rows under it, and each row it limits relies on it.
A title holds 120 characters, an option 80, an owner 40 and a source 120 (`penny/tree/model.ts`).

Each row keeps who stands behind it (`review`): `reviewed` once the captain marks it or picks it, `unreviewed` for every row the first mate writes and each typed idea, and `changed` when a row above it got a new title or one of its choices was reversed.
No write of the first mate's marks a row reviewed.
A change the first mate makes to what a reviewed row says makes it unreviewed again.
A row whose title the first mate changes no longer says "you said" or "you picked", since the words are no longer the captain's.
The words themselves stay: a typed title the first mate rewords, and a reason it replaces, are kept on the row (`words`), oldest first, and shown under its reason as `before: “...”`.

A cut row leaves the picture with everything under it and waits behind the window's "N cut" line, where a press adds it back.

## The trees

Each project has at most one tree, and an idea with no project yet has one of its own; any number of trees can have no project.
Every row with no parent is the World row of a tree, and `project` on it is the id of the project the tree belongs to (`Row` in `penny/tree/model.ts`).
A project is one the task board lists with a repository, so Scratch has no tree.

The window draws one tree at a time.
Its idea's words stand at the root beside Penny's icon; a press on them, or P, lists the trees, one line a tree: its World row's title and its project (`slotsOf`).
The list stands in this order:

1. The trees that have a project, as the task board orders projects.
2. The trees with no project; one whose project is gone from the board stands here too.
3. Each project with no tree yet, but no archived one.
4. A line for a new idea with no project.

Opening a line with no tree yet puts the keyboard in the field, and the idea typed there becomes that tree's World row.
The tree shown last is the one the window opens on, on every computer.
A tree the first mate starts is shown at once, unless the keyboard is in the tree; then the one being read stays.
A project removed and added again has a new id, so its tree stands with those that have no project until the first mate gives it back with `set`; `read` lists such trees when it names a project that has none.
Two windows can each start a tree for one project at the same moment; both stay in the list, and the project's `read` names the other.

## The window

Once there is a tree, it fills the middle of Penny's home, between the rails and over the message box, and hides behind a card, the greeting and the sign-in steps in the place it was left.
With no tree the home shows Penny's icon, and the first idea goes to the first mate through the message box.

The picture stands at the start of the window (`layoutOf` in `penny/tree/layout.ts`):

- The rows every leaf shares stand up the trunk, and the branches fan out over it with the leaves on the rim.
- A leaf is a row with nothing uncut under it: filled once its task is done, ringed in the accent while its task runs or a choice on it was reversed, and hollow before.
- Past 150 leaves (`LEAVES_MAX`) each Part draws as one dot sized by its count; when even the Parts are more than that, each branch does.
  Every leaf is drawn once or counted in one dot, so the dots always add up to the leaves.
- The names are the branches off the fork; one that would cover another, or the words beside the tree, hides until its branch is pointed at.
- A press on a branch opens it as the whole tree, and Escape or Whole tree goes back out; a press on a leaf, or on a row of the trunk, opens that row.

A tree made while the window is open grows one level at a time, once, its count climbing with it; a tree that was there already draws at once, and so does every tree under reduced motion.

Beside the picture is the one place to read (`Reading.tsx`), which shows the first of these that there is:

1. A card that is waiting ("A card that arrives").
2. The leaf opened: its title, who asked and why, the need it serves, what else changes with it, and its options.
   Under them stand Make a task or Open and its key, Reviewed, Cut or Add back, and Leave it.
3. How many leaves the last press changed, with Undo.
4. What the row pointed at is and why it is there.
5. The next choice the crew made alone ("Choices").
6. The count of leaves and how many are built.
   In a branch opened as the whole tree, its five steps stand here: Question, Delete, Simplify, Speed up and Automate.
   Automate opens once the four before it are done on that branch; undoing one of them undoes Automate; nothing else is locked.

The "N cut" line stands under the count.
From 10 cut rows on, the add-back meter stands under it: rows added back over rows cut in the branch in focus.
Under 10% it turns ember and says to cut more; it never blocks anything.
The window also counts the saved rows no tree can draw, since a row cannot be read or the one above it is gone; they stay saved.

One field stands under it all.
With a leaf open it takes an option in the person's own words, in the list of trees it takes a new idea, and everywhere else it asks What feels off?
What is typed on a leaf becomes a row under it, or under the nearest row above that is not cut.
An idea the store refuses goes back in the field.

The picture is for the eye and the pointer.
A screen reader reads the same rows as a plain list (`Rows` in `PennyTree.tsx`): each row's level, title, state or count, and reason; it is one Tab stop and holds the keyboard for the picture.

In a window too narrow for two columns, the picture stands over the words.

A linked phone does not show the idea tree: Penny ships no phone app, and the panel Infinitary's app drew on one is gone.

### A card that arrives

While the keyboard is in the tree, no card comes up over it (`treeHold`, read by `holdOf` in `src/renderer/src/app/stackActions.ts`), so no card takes a key meant for the tree.
The same goes for a card, a past card or a task record the first mate shows, a panel's own card, and the one that says Secrets is locked, which join the stack's records marked `waits` (`src/renderer/src/penny/tree/waiting.ts`).
Settings is the exception: opened by the first mate, it still takes the window from the tree.
The window names the newest on one line, Waiting for you, and Open brings it up.
The hold ends when the person moves the keyboard elsewhere, such as into the message box, or when the tree itself goes, and what waited comes up then, behind anything the person has just opened.
The window losing focus to another app ends nothing.
Merges, payments and sign-ins stay cards of their own.

### Keys

Open idea tree (⌘T, or by name in command search) brings the window up with the keyboard in it, and closes what the person opened over it.
The keys below work anywhere in the window outside the field.

| Key | Does |
| --- | --- |
| ↑ ↓, K J | Out along a branch, or back toward the trunk; in a list, move between its lines |
| ← →, H L | Round to the next row as far out |
| ⏎ | Open the row pointed at, or the line selected |
| Esc, ⌫ | One step back |
| 1 to 5 | Pick an option: it becomes a reviewed row under the leaf, once however often it is picked. In a list, the digit opens that line; on a choice, 1 keeps and 2 reverses |
| D | Cut the row, or add a cut row back; a World row is never cut |
| W | Mark the row reviewed |
| T | On a Piece, ask for a task, or open the task it became; one that was dropped is asked for again |
| P | List the trees, or go back to the one drawn |
| N | Go to the next choice |
| F | Go to the field that takes what feels off |
| U | Take back the last press that changed the tree ("Taking back a press") |

A held key acts once, as it presses a control once everywhere in the app (`docs/keyboard.md`); only a key that moves keeps moving while held.
In the field ⏎ sends what is typed, and Esc empties it, then leaves it.
A press that takes its own button away leaves the keyboard on the rows.
A press is drawn at once and saved on the tree as the store holds it by then (`savePress` in `penny/tree/model.ts`), so it writes only the fields it changed.
When another computer or the first mate changed one of those fields first, or answered the choice first, theirs stands and the window says "not saved".
A leaf with no options shows one button that drafts a message asking the first mate for five; the captain sends it.

### Taking back a press

U, or a press on Undo, takes back the last press that changed the tree, whatever it was: a cut or an add back, a review mark, a step, a picked option, a typed idea, an ask for a task, or Keep and Reverse.
Moving and opening change no tree and are not taken back.
Pressed again it takes back the one before, up to 20 (`PRESSES_MAX`), and brings the row it changed into view.
The presses are saved with the tree, so U works the same after a restart and on another computer.
It puts back only what the press changed, so what the first mate changed on the row since stays (`takeBack` in `penny/tree/model.ts`).
A picked option or a typed idea goes away only while its row still reads as the press made it: once the first mate gave it a reason, options or a new title, it stays.
Undo is gone while the last press is past taking back, and never offers an older one in its place: the crew undid the reversal, rows or a choice hang on the added row, or the row was changed again since, such as a Piece given its task.
A task the first mate is already filing when its ask is taken back is still filed; it waits and starts nothing.
A tree saved before its presses were offers its newest Keep or Reverse until the next press.

### What feels off

What is typed in the field while it asks What feels off? is searched for in every tree.
Up to three leaves that could cause it light up in the picture and stand beside it as a list, likeliest first; when they are in another tree, that tree is shown.
Opening one shows who asked and why, up to five options, and the leaves that change with it, drawn as dotted lines.
Who asked and why come from the nearest row that says either, from the leaf up to its Need (`reasonFor`).
Esc goes back to the ones found.

Where nothing is found, Penny asks one question back, where they notice it, and searches once more with both answers; it never asks a second.
The search changes no row.

A row can name the rows it relies on (`relies`), as the crew's report said or as the limits on it; relying on a row means relying on every leaf under it.
What changes with a leaf is each leaf that relies on it, on a row above it, or on another leaf that changes with it (`changesWith` in `penny/tree/model.ts`).

The search has two steps (`penny/vault/search.ts`):

1. Plain text, on this computer, over each leaf's title, its reason, the rows above it, its choices, and its task and that task's reports.
2. One question to a decision model, which picks the likeliest leaf, whether or not a word of it matched, and puts it first.
   It names 100 leaves at most, the ones the text found first, each by its Need, its Part and itself, and no other row above it.
   It is the use `whats-off`, off until the person allows it, since the names of what they are building leave the computer (`docs/decision-models.md`, "The uses").
   Off, unsure or failed, the text's own order stands.

The window saves what was typed in the trees' own store under `off:<id>`, the home saves its answer there, and the window takes both away once it has them.

### From a Piece to a task

A Piece is small enough to be one task, so T, or Make a task, hands the Piece to the first mate.
The press writes `asked` on the row, which then says "task asked for"; the home tells the first mate once (`penny/tree/pieceTask.ts`), whichever computer the press came from.
The first mate files one task on request in the tree's project, with the Need above the Piece and each limit on it, their owners and their reasons, and sets the task's key on the row.
The press starts no work, and a merge, a payment, a sign-in and a public post keep their own cards.

The row's reason then ends with the key and the task's state, and T or the button opens the task:

| Says | When |
| --- | --- |
| waits | The task has not started, or its crewmate has stopped |
| runs | A crewmate is starting or working on it |
| done | It closed as done |
| dropped | It was dropped; T or the button then asks for a new task |

The state is read live from the task board; a task the board no longer lists is looked up once among closed work (`src/renderer/src/penny/tree/tasks.ts`), and one that is in neither shows its key alone.
A cut Piece with no task has no button.
Until a key is set, `read` marks the Piece "task asked for" and says it waits, so an ask the first mate missed is not lost.

### Choices

A choice the crew made alone hangs on its row.
Choices are ranked hardest to undo first, then by how many people they reach, then oldest first (`ranked`).
At rest the window asks the first one of the tree shown: what was chosen, why, the row it is on, how hard it is to undo and who it reaches, with Keep and Reverse as its picks, 1 and 2, and its leaf ringed in the picture.
A branch opened as the whole tree shows its count instead, and N goes to the next choice, in whichever tree it hangs.
Keep records that the captain kept it.
Reverse marks the row changed and records the reversal, which the first mate reads at its next look at the tree and then undoes.

Keep and Reverse write the tree's own record and nothing else.
A merge, a payment, a sign-in and a public post are never such choices: each keeps the card and the consent the app already asks for.

## What the first mate writes

The first mate reaches the tree through one tool, `idea_tree`, with six actions:

| Action | Does |
| --- | --- |
| `read` | Answers a tree's outline, each row with its id: the one the window opens on, or `project`'s. Without a project or a row it adds a line for each other tree. Then what waits: the selected row without options, each choice recorded on the rows read, with the task that made it and the captain's answer, the count of choices to triage in every tree, each reversed choice still to undo in any tree, each Piece the captain asked a task from, and how many saved rows are in no tree. A row's marks name its options, each by the key that picks it, its ticked steps, the task it became and, with rows under it, its branch's add-back count and percent, and the words it had before it was reworded. A cut row's own rows are counted, not listed, until `read` names that row |
| `find` | Answers up to three leaves that could cause what `text` says feels off, each with who asked, why, what changes with it, and the keys of its task, choices, reports and conversations; with none, the one question to ask ("What feels off") |
| `add` | Adds an outline's rows under a row; with no row it starts a tree, `project`'s when it names one, from an outline whose first line is `World:` |
| `set` | Edits one row: its title, owner, source, options, or cut and add back, but never a cut World row; on a World row also the `project` its tree belongs to, and on a Piece the `task` it became, by a key the task record has; an empty one takes it off; and `relies`, the rows it relies on, each by its id or its task's key |
| `choice` | Records a choice the crew already made alone, and the task that made it; one the row already has, in the same words, is refused with the answer it got |
| `undone` | Marks a reversed choice undone |

`project` is a project's name as the captain says it, or its key; a name no project has is refused with the names there are, and so is a second tree for one project.
`choice` takes the kind of thing chosen and refuses a merge, a payment, a sign-in and a public post, in words that say what does pass (`recordChoice`).
A call is an `action` and one open `fields` object holding everything that action takes, the row's id included: the guide spells both and the tool alone checks them, so the first mate's fixed prompt, sent with every request, carries none of it (`docs/orchestrator-contract.md`, "The fixed-context budget").
A refusal names the line, the row or the field and what fits, with the limit a long one broke, so the first mate can correct the call.
While neither the runbook nor a copy of your own is on, the tool answers that it is off and writes nothing, and the window is hidden (`HIDDEN_KEY`).

## The outline

The tree is read and written as plain text, one row a line (`penny/tree/outline.ts`):

```
World: Anyone can build what they can explain
  Secret: Most ideas die between steps
    Who: Solo builders with a half-built product
      Need: Every detail filled in from the ground up  [you · message of Dec 22]
        Part: Idea tree
        x Part: Graph view
        + Part: Add-back meter
```

Two spaces indent a level.
A row under another may leave its level out and takes the next one down; a level that is named has to be that one.
Two spaces and a bracket give the owner and the source, `[owner · source]`, or the source alone.
`x ` before a named level marks a cut row and `+ ` one that was cut and added back; a row with no level keeps them as part of its title.
A line that would save a bullet, or a bracket meant for the owner and the source, as part of its title is refused: one that starts with `- `, one space before the bracket, a bracket left open, or a `[` or `]` inside it.
So a title in an outline never ends in a bracket of its own, such as `Sync [beta]`; `set` can give a row that title.

## What the first mate is told

The runbook's guide (`guide.md`) is served as one index line and read whole when the captain explains what they are building or a report names a choice made alone.
It says what each `idea_tree` action takes, how to break an idea down, how long each part may be, to find the real reason for a need before asking and keep it in the person's own words, how to name its owner when the captain speaks for someone else, to write options, the order of the five steps, to propose more cuts under 10%, how a Piece becomes a task, what to do when something feels off, and how to record and undo choices.
Its Backtrack section turns one prompt into a whole tree, from the end backward: the World it makes, the Secret and who badly wants it, then the needs, parts and leaves, each leaf one task or a limit; it cuts a leaf with no person and no reason, and asks the captain only the choices it cannot settle, one at a time.
The crew's section (`crew.md`) asks each crewmate, whatever its work or project, to name the choices it made alone in its report, and the tasks or parts its work relies on.
It says a merge, a payment, a sign-in and a public post are never such choices: each keeps the card and the consent it has.
What a model does with that guidance is its own judgment; the code holds only the typed rules above.

## The vault

The vault is one database file of Penny's own, `penny/vault.db` in the data folder, with text search (`penny/vault/vault.ts`).
It is an index and never a copy: it holds each leaf's id, the keys of the task, choices, reports and conversations behind it, and which words it can be found by, and no text can be read back from it as written.
The host alone writes it, and no model does.
Every search first brings it level with the trees and the task record, so it is never behind them, and a missing, damaged or older file is built again from them.
Words are matched by their stem in English and by pairs of letters in Chinese, Japanese, Korean and Thai, which put no spaces between words (`penny/vault/words.ts`).

### How well it finds

`node penny/vault/measure.ts` tries the complaints in `tests/fixtures/idea-tree-search/` on the made-up tree beside them, by plain text alone, and prints how often a right leaf is among the three and every complaint it missed.
It asks no decision model, so it says nothing of how often a model's pick is right.
A Claude model wrote the tree, and another, without seeing the search, wrote the complaints and their right answers, so a real tree may come out lower.
For a real tree, name its record and a list of complaints, each with the titles of the leaves that would be right: `node penny/vault/measure.ts <data folder>/firstmate.db <complaints.json>`; it reads the record and writes nothing to it.

## Saved data

The trees are kept together in the panel store under the id `penny-tree-panel` (`docs/saved-data-compatibility.md`, "The idea tree").
A copy of the runbook made your own (`docs/runbooks.md`, "Making a built-in yours") keeps its trees in that same place, so turning on either shows them all, and the first mate's tool works with both (`panelSlice`, `penny/tree/copiedTrees.ts`).
A copy whose files name other levels counts the rows it cannot read, as the built-in counts that copy's.
A copy made while the runbook still had a panel keeps its old card on the rail, over the same trees; the window shows beside it.
A runbook added from elsewhere that replaces the built-in keeps its trees apart, under its own id and folder, and the tool never reads them.
Copies once kept their trees apart too: each start, and each change to the runbooks, moves those in with the rest (`gatherCopiedTrees`), leaving every other runbook's rows where they are, and the window opens where one was open last.
Purge task data in Settings keeps every tree, in either kind of place (`holdsIdeaTree`, `penny/tree/ideaTree.ts`), and Reset deletes them with everything else.
The purge deletes the vault's file, which the next search builds again from what is left.
A Piece whose task the purge deleted keeps that task's key, which then opens nothing.
Each row and each choice is its own key, so a write redraws one row and two writers never overwrite each other's rows.
The store holds 1 MiB for a panel, about five thousand rows; a write past it is refused, the window says "not saved" and the tool says how far it got.
