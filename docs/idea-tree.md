# The idea tree

The idea tree is Penny's own front end (`STRATEGY.md`, "The idea tree"): what a person is building, broken into smaller and smaller rows, with the choices the crew made alone hanging on the rows they serve.
It is the Idea tree runbook (`resources/runbooks/penny-tree/`), a built-in runbook that is on in a fresh install and switched in Settings, Runbooks.
While it is off, its panel, its card, its command and its guidance are gone, and the tree it saved stays.

## Where its parts live

| Part | Where |
| --- | --- |
| The runbook: its manifest, the first mate's guide and the crew's section | `resources/runbooks/penny-tree/` |
| The panel on the rail and its card | `resources/runbooks/penny-tree/panel/` |
| The tree's rules, shared by the card and the core | `resources/runbooks/penny-tree/panel/model.ts` |
| The outline text and what the first mate may write | `penny/tree/outline.ts`, `penny/tree/ideaTree.ts` |
| The first mate's `idea_tree` tool | `penny/tree/ideaTreeTool.ts` |
| Telling the first mate a Piece was asked to become a task | `penny/tree/pieceTask.ts` |
| Where a copy of the runbook keeps its trees | `penny/tree/copiedTrees.ts` |
| The search of what feels off, and the index behind it | `penny/vault/` |
| The review colors | `src/renderer/src/design/review.css` |
| Unit tests | `tests/penny/` |
| The journeys | `tests/e2e/idea-tree.spec.ts`, `tests/e2e/idea-tree-kept.spec.ts`, `tests/e2e/idea-tree-feels-off.spec.ts` |

The panel is an ordinary built-in runbook panel (`docs/runbooks.md`, "Built-in panels"), so the phone draws it from the same code.
Infinitary's own files name the idea tree only where a list has to: the built-in panel and runbook lists, the first mate's tool list, its wakes, the message catalog and the frame stylesheet.

## The tree

A row is one line: a level, a title, and where it came from; a narrow card draws it by "On a phone".
The levels run top down: World, Secret, Who, Need, Part and Piece.
A row's own rows take the next level down, and a Piece breaks into Pieces.
A tree has one World row at its top, and that row says whose tree it is ("The trees").
A Need names its owner and its source; one with no source reads "why: missing" until the first mate finds the reason.
The source says where the need was said and then why, in that person's own words: `Dec 9 call: any longer and nobody will do it`.
A Need the captain gives for someone who has not said it themselves names both as its owner, such as `you, for Marcus`.
A Need that only limits the rest, such as costing nothing to run, is a leaf and no task: it has no rows under it, and each row it limits relies on it.
A title holds 120 characters, an option 80, an owner 40 and a source 120 (`panel/model.ts`).

The 3 px bar at a row's start, the row at the top of the view included, says who stands behind it, in three tokens every frame's stylesheet carries (`src/renderer/src/design/review.css`):

| Bar | Means | Set by |
| --- | --- | --- |
| White (`--review-yours`) | The captain reviewed the row | W, or picking an option |
| Blue (`--review-ai`) | Nobody reviewed it yet | Every row the first mate writes, and a typed idea |
| Yellow (`--review-changed`) | Something changed since it was reviewed | A new title on a row above it, or Reverse on one of its choices |

No write of the first mate's marks a row reviewed.
A change the first mate makes to what a reviewed row says turns it blue again.
A row whose title the first mate changes no longer says "you said" or "you picked", since the words are no longer the captain's.
The words themselves stay: a typed title the first mate rewords, and a reason it replaces, are kept on the row (`words`), oldest first, and shown under its reason as `before: “...”`.
A cut row stays in the tree, struck through and closed over its own rows, whether it stood open or closed before; at the top of the view it is struck through too.
Adding it back opens it.

## The trees

Each project has at most one tree, and an idea with no project yet has one of its own; any number of trees can have no project.
Every row with no parent is the World row of a tree, and `project` on it is the id of the project the tree belongs to (`Row` in `panel/model.ts`).
A project is one the task board lists with a repository, so Scratch has no tree.

The card draws one tree at a time.
The top line starts with P and the drawn tree's project, or "no project"; it is there once a project or a second tree is.
P, or a press on it, puts the list of trees in the rows' place, one line a tree: its project, its World row's title, its bar and how many of its choices wait (`slotsOf`).
The list stands in this order:

1. The trees that have a project, as the task board orders projects.
2. The trees with no project; one whose project is gone from the board stands here too.
3. Each project with no tree yet, but no archived one.
4. A line for a new idea with no project.

Opening a tree shows its World row as the top of the view.
Opening a line with no tree yet puts the keyboard in the idea field, and the idea typed there becomes that tree's World row.
The tree shown last is the one a card opens on, on every computer and phone.
A tree the first mate starts is the one the next card opens on; a card already open stays on its own.
A project removed and added again has a new id, so its tree stands with those that have no project until the first mate gives it back with `set`; `read` lists such trees when it names a project that has none.
Two windows can each start a tree for one project at the same moment; both stay in the list, and the project's `read` names the other.

The choices of every tree wait in one queue: the count, N and the badge numbers cover them all, and N goes to the tree the next choice hangs in.

## The card

The card (`cards/tree.tsx`) is the whole front end: no second view, no side panel and no settings of its own.
Open it with Open idea tree (⌘T, or by name in command search) or from the panel's row on the right rail.

From the top it shows:

1. One line: the tree drawn ("The trees"), choices to triage, and how many other things wait for the captain's answer, read from the task board.
   It also counts the saved rows no tree can draw, since a row cannot be read or the one above it is gone; they stay saved.
2. The path to the focused row, once the focus is below the World row.
3. The focused row.
4. The five steps of the focused branch: Question, Delete, Simplify, Speed up and Automate.
   Automate opens once the four before it are done on that branch; undoing one of them undoes Automate; nothing else is locked.
5. The add-back meter of the focused branch: rows added back over rows cut.
   Under 10% it turns ember and says to cut more; it never blocks anything.
6. The rows under the focused row, one line each ("On a phone" says how a narrow card draws them).
7. The selected row's whole owner and source, wrapped, where its own line cuts them to fit or leaves them out; a cut row shows them too, and a need with no source says "why: missing".
   Under them, the words the first mate has since replaced.
8. The selected row's options, up to five, after its touch buttons on a touch screen ("Touch"); a cut row shows none.
9. One field to type an idea.

With no tree yet the card shows the field, under P once there is a project, and the first idea typed becomes a World row.

### Keys

The rows are one Tab stop and the keys below work anywhere in the card outside the idea field.
A card its key or command search put up takes the keyboard on its rows, or on the idea field while the tree is empty; one a press on the rail put up leaves the keyboard where it was.

| Key | Does |
| --- | --- |
| ↑ ↓, K J | Move the selection; ↑ on the first row selects the row at the top of the view |
| → ← | Open or close the selected row; ← on a closed row or the row at the top goes up a level |
| ⏎ | Focus the selected row: it becomes the top of the view |
| ⌫ | Go back up a level |
| 1 to 5 | Pick an option: it becomes a white row under the selected row, once however often it is picked |
| D | Cut the selected row, or add a cut row back, at the top of the view too; a World row is never cut |
| W | Mark the selected row reviewed |
| T | On a Piece, ask for a task, or open the task it became; one that was dropped is asked for again |
| P | List the trees, or go back to the one drawn; in the list ↑ ↓, or K J, move and ⏎ opens |
| N | Open the next choice card |
| F | Say what feels off, or go back to the tree ("What feels off") |
| K, R | Keep or reverse the open choice, while its own row is selected; on any other row K moves up and R is the app's key |
| U | Take back the last press that changed the tree ("Taking back a press") |

A held key acts once, as it presses a control once everywhere in the app (`docs/keyboard.md`); only an arrow, J or K keeps moving while held, and a held K stops at the open choice's row.
A click on a row selects it, the row at the top of the view included, so the World row is reviewed as any other.
A click on a row's open mark closes or opens that row and selects it.
A second click on the selected row focuses it, as Enter does.
A press on a step of the path goes up to that row and keeps the row on the way back down selected, as ⌫ does one level at a time.
A press that takes its own button away, as Keep, Reverse and World in the path can, leaves the keyboard on the rows.
An idea typed in the field becomes a blue row under the selected row, or under the World row of the tree selected in the list.
With a cut row selected, or a row inside a cut branch, it goes under the nearest row above that is not cut and in no cut branch, since the first mate's `read` lists nothing under a cut row.
An idea the store refuses goes back in the field.
A press is drawn at once and saved on the tree as the store holds it by then (`savePress` in `panel/model.ts`), so it writes only the fields it changed.
When another device or the first mate changed one of those fields first, or answered the choice first, theirs stands and the card says "not saved".
A row with no options shows one button that drafts a message asking the first mate for five; the captain sends it.

### Taking back a press

U, or a press on undo in the top line, takes back the last press that changed the tree, whatever it was: a cut or an add back, a review mark, a step, a picked option, a typed idea, an ask for a task, or Keep and Reverse.
Moving, opening and closing rows change no tree and are not taken back.
Pressed again it takes back the one before, up to 20 (`PRESSES_MAX`), and brings the row it changed into view.
The presses are saved with the tree, so U works the same after a restart and on another computer or phone.
It puts back only what the press changed, so what the first mate changed on the row since stays (`takeBack` in `panel/model.ts`).
A picked option or a typed idea goes away only while its row still reads as the press made it: once the first mate gave it a reason, options or a new title, it stays.
Undo is gone from the top line while the last press is past taking back, and never offers an older one in its place: the crew undid the reversal, rows or a choice hang on the added row, or the row was changed again since, such as a Piece given its task.
A task the first mate is already filing when its ask is taken back is still filed; it waits and starts nothing.
A tree saved before its presses were offers its newest Keep or Reverse until the next press.

### What feels off

F, or a press on feels off? in the top line, turns the idea field into one that takes a complaint, in the person's own words.
Its answer stands in the rows' place: up to three leaves that could cause it, likeliest first, from every tree.
A leaf is a row with nothing uncut under it, other than a World row; each one found shows its title, who asked and why, and the other leaves that change with it.
Who asked and why come from the nearest row that says either, from the leaf up to its Need (`reasonFor`).
The arrows, or K J, move, ⏎ or a tap opens the leaf in its tree, and ⌫ or F goes back.

Where nothing is found, the card asks one question back, where they notice it or what they were doing, and searches once more with both answers; it never asks a second.
The search changes no row.

A row can name the rows it relies on (`relies`), as the crew's report said or as the limits on it; relying on a row means relying on every leaf under it.
What changes with a leaf is each leaf that relies on it, on a row above it, or on another leaf that changes with it (`changesWith` in `panel/model.ts`).

The search has two steps (`penny/vault/search.ts`):

1. Plain text, on this computer, over each leaf's title, its reason, the rows above it, its choices, and its task and that task's reports.
2. One question to a decision model, which picks the likeliest leaf, whether or not a word of it matched, and puts it first.
   It names 100 leaves at most, the ones the text found first, each by its Need, its Part and itself, and no other row above it.
   It is the use `whats-off`, off until the person allows it, since the names of what they are building leave the computer (`docs/decision-models.md`, "The uses").
   Off, unsure or failed, the text's own order stands.

A panel cannot call the home, so the card saves what was typed in the trees' own store under `off:<id>`, the home saves its answer there, and the card takes both away once it has them.

### Touch

Everything a key does, a finger can do.
A tap selects a row, a second tap makes it the top, and a tap on its open mark closes or opens it.
A tap on the project's name lists the trees, and one tap there opens a tree.
On a touch screen two buttons sit under the rows, after a Piece's task button and before the selected row's options: Cut, which reads Add back on a cut row, and Reviewed, which stays lit once the row is reviewed.
A Piece's task button stands before them.
They do what D and W do, so Cut is not there for a World row.
A computer with any touch screen has them, beside its keys and pointer (`any-pointer: coarse`); a window with none draws the card without them.
There each row, the one at the top of the view included, its open mark, the project's name and each press under the rows is at least 44 px high.
However short the card, as on a small phone, two and a half such rows stay in view, a pressed row brings the first button under the rows with it, and the page scrolls for the rest.

### On a phone

On a card 480 px wide or less, as every phone's is upright, a row's title has the row's whole width and wraps to a second line, which fits the same 44 px; in the list of trees it shares the width with the project's name.
An option wraps, so its words show whole.
A row leaves its owner and source to the selected row's line under the rows.
A short note (why: missing, you picked, you said, a Piece's task) stands under its title.
The selected row's fill and the meter's track are clear tints, so they show on any card: an Android phone's card has the color `--bg-3`, an iPhone's and a computer's `--bg-2`.

### From a Piece to a task

A Piece is small enough to be one task, so T, or the first button under the rows on every screen, hands the selected Piece to the first mate.
The press writes `asked` on the row, which then says "task asked for" while the button stays, dimmed; the home tells the first mate once (`penny/tree/pieceTask.ts`), whichever computer or phone the press came from.
The first mate files one task on request in the tree's project, with the Need above the Piece and each limit on it, their owners and their reasons, and sets the task's key on the row.
The press starts no work, and a merge, a payment, a sign-in and a public post keep their own cards.

The row then says the key and the task's state where another row says where it came from, and T or the button opens the task:

| Says | When |
| --- | --- |
| waits | The task has not started, or its crewmate has stopped |
| runs | A crewmate is starting or working on it |
| done | It closed as done |
| dropped | It was dropped; T or the button then asks for a new task |

The state is read live from the task board; a task the board no longer lists is looked up once among closed work (`panel/tasks.ts`), and one that is in neither shows its key alone.
A cut Piece with no task has no button.
Until a key is set, `read` marks the Piece "task asked for" and says it waits, so an ask the first mate missed is not lost.

### Choice cards

A choice the crew made alone hangs on its row as a violet badge holding its rank; one on the row at the top of the view hangs on the head.
Choices are ranked hardest to undo first, then by how many people they reach, then oldest first (`ranked`).
The open choice shows what was chosen, why, how hard it is to undo, who it reaches, a link to its row, and Keep and Reverse.
A choice that opens is brought into view under its row and stays open while the selection moves on; the list follows the selection.
K and R answer it only while its own row is selected, and Keep and Reverse name their keys only then; the two buttons answer it wherever the selection is.
A choice whose row is closed away or outside the focused branch waits until N or its badge brings it back.
Keep records that the captain kept it.
Reverse turns the row yellow and records the reversal, which the first mate reads at its next look at the tree and then undoes.

Keep and Reverse write the tree's own record and nothing else.
A merge, a payment, a sign-in and a public post are never choice cards: each keeps the card and the consent the app already asks for.
The top line's second count is the tasks waiting on the captain, as the task board counts them, so a card that belongs to no task is not in it.

## What the first mate writes

The first mate reaches the tree through one tool, `idea_tree`, with six actions:

| Action | Does |
| --- | --- |
| `read` | Answers a tree's outline, each row with its id: the one a card opens on, or `project`'s. Without a project or a row it adds a line for each other tree. Then what waits: the selected row without options, each choice recorded on the rows read, with the task that made it and the captain's answer, the count of choices to triage in every tree, each reversed choice still to undo in any tree, each Piece the captain asked a task from, and how many saved rows are in no tree. A row's marks name its options, each by the key that picks it, its ticked steps, the task it became and, with rows under it, its branch's add-back count and percent, and the words it had before it was reworded. A cut row's own rows are counted, not listed, until `read` names that row |
| `find` | Answers up to three leaves that could cause what `text` says feels off, each with who asked, why, what changes with it, and the keys of its task, choices, reports and conversations; with none, the one question to ask ("What feels off") |
| `add` | Adds an outline's rows under a row; with no row it starts a tree, `project`'s when it names one, from an outline whose first line is `World:` |
| `set` | Edits one row: its title, owner, source, options, or cut and add back, but never a cut World row; on a World row also the `project` its tree belongs to, and on a Piece the `task` it became, by a key the task record has; an empty one takes it off; and `relies`, the rows it relies on, each by its id or its task's key |
| `choice` | Records a choice the crew already made alone, and the task that made it; one the row already has, in the same words, is refused with the answer it got |
| `undone` | Marks a reversed choice undone |

`project` is a project's name as the captain says it, or its key; a name no project has is refused with the names there are, and so is a second tree for one project.
`choice` takes the kind of thing chosen and refuses a merge, a payment, a sign-in and a public post, in words that say what does pass (`recordChoice`).
A call is an `action` and one open `fields` object holding everything that action takes, the row's id included: the guide spells both and the tool alone checks them, so the first mate's fixed prompt, sent with every request, carries none of it (`docs/orchestrator-contract.md`, "The fixed-context budget").
A refusal names the line, the row or the field and what fits, with the limit a long one broke, so the first mate can correct the call.
While neither the runbook nor a copy of your own is on, the tool answers that it is off and writes nothing.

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

## On the rail

The panel (`panel.tsx`) is one row on the right rail: the World row's title of the tree a card opens on, and the count of choices to triage in every tree.
It takes no room until there is a tree; when rows are saved and no tree can be drawn, it stays, named Idea tree, and opens the card that counts them.
A phone draws the row on its Panels tab and the card on Home, from this same code (`docs/ios.md`, "Panels").
There it is worked by touch alone ("Touch").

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

The trees are kept together in the panel store under the panel's id, `penny-tree-panel` (`docs/saved-data-compatibility.md`, "The idea tree").
A copy of the runbook made your own (`docs/runbooks.md`, "Making a built-in yours") keeps its trees in that same place, so turning on either shows them all, and the first mate's tool works with both (`panelSlice`, `penny/tree/copiedTrees.ts`).
A copy whose files name other levels counts the rows it cannot read, as the built-in counts that copy's.
A runbook added from elsewhere that replaces the built-in keeps its trees apart, under its own id and folder, and the tool never reads them.
Copies once kept their trees apart too: each start, and each change to the runbooks, moves those in with the rest (`gatherCopiedTrees`), and the card opens where one was open last.
Purge task data in Settings keeps every tree, in either kind of place (`holdsIdeaTree`, `penny/tree/ideaTree.ts`), and Reset deletes them with everything else.
The purge deletes the vault's file, which the next search builds again from what is left.
A Piece whose task the purge deleted keeps that task's key, which then opens nothing.
Each row and each choice is its own key, so a write redraws one row and two writers never overwrite each other's rows.
The store holds 1 MiB for a panel, about five thousand rows; a write past it is refused, the card says "not saved" and the tool says how far it got.
