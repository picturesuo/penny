# Trim the first mate's text after the first pull from Infinitary

The pull from Infinitary brought 34 contract revisions, and the first mate core read 22,455 tokens against its 21,820 budget: 635 over.
This trim takes 636, so the core reads 21,819, 1 under the unchanged budget.
The crewmate prompt and both budgets are unchanged.
About 430 tokens move into guides, which are read only when their moment comes.

What moved, and its one home now:

- The delivery guide: what a Not signed in answer asks, where an override's words may come from, and what a crewmate on an unsafe data reader's work can reach.
  This replaces the homes `reader-*` revisions named for that reach.
- The outside-actions guide: how a rule hears sooner than a clock allows and `moment_tag`'s rules.
  This replaces the home `schedule-prompt-sooner.md` named; `schedule_prompt`'s refusal of a short interval still says the same words.
- The questions guide: how a card shows a change to wording in force.
  A crewmate still reads it in its own card rules.
- The task-settings guide: what `leave_behind` does for a computer out of reach.

The guide list now says to read the questions guide before a card confirming new words for wording in force, and the delivery guide before an unsafe data reader.
No rule's home is a refusal.

Served sentences removed or altered (`node scripts/served-sentences.ts`, from the merged text to this trim):

1. prompt
   - Before: On Not signed in, one decision card: default to the sign-in effect; offer the way keeping it on this computer when named.
   - After: On Not signed in, the delivery guide.
   - Mark: moved; the delivery guide says "On Not signed in, one decision card: default to the sign-in effect; offer the way keeping the project on this computer when named."
2. prompt
   - Before: Offer the sign-in's listing, not a link request.
   - Mark: moved; the delivery guide says it word for word.
3. prompt, the guide list
   - Before: questions - before a card with a question's fields; ... delivery - a hold, a review, a blocker, a missing required document, ...
   - After: questions - before a card with a question's fields or one confirming new words for wording in force; ... delivery - a hold, a review, a blocker, an unsafe data reader, a missing required document, ...
   - Mark: kept; two moments added, none removed.
4. prompt
   - Before: A card that asks to confirm a change to wording already in force - ... - shows it in <figure data-inf-wording>, ...; the app marks what changed.
   - Mark: moved; the questions guide says it word for word.
5. tool emit_card
   - Before: Your cards are headed first mate.
   - Mark: dropped; it describes what the app draws and asks nothing.
6. tool emit_card · files
   - Before: Files to save, by absolute path in the evidence folder of a task in task_id or related, as body pictures
   - After: Files to save, each named as the composition guide says
   - Mark: dropped as a repeat; the composition guide already says "For you, a picture, demo, sound, font or data file is named by its absolute path in the evidence folder of a task the card names in task_id or related, never a working-copy path; emit_card's files saves one for the captain."
7. tool spawn_crewmate · shape (delivery_ask and rigor_ask)
   - Before: Or when a standing direction says so, cited in direction.
   - Mark: dropped as a repeat; the direction parameter still says "The standing direction served to this work that its rigor_ask, delivery_ask, runs_on_ask or autonomy_ask come from instead of the user's words". That parameter is now the only place the exception is said.
8. tool spawn_crewmate · shape (unsafe_data_reader)
   - Before: Its crewmate gets no shell or browser and reads only its own project ...; every other call it makes waits for the captain's click.
   - After: What it can reach, read before setting it: the delivery guide.
   - Mark: moved; the delivery guide says it word for word.
9. tool spawn_crewmate · shape (unsafe_data_reader)
   - Before: It has no folder for files, so it can never open an email's attachment or any other file an integration saves: a brief that needs one is not a reader's.
   - Mark: moved; the delivery guide says it word for word.
10. tool steer_crewmate · task_id
    - Before: Task id or key from context or spawn
    - Mark: dropped; the parameter's name says it.
11. tool steer_crewmate · message
    - Before: What the crewmate should know or do next
    - Mark: dropped as a repeat; the tool still says "Send guidance, feedback or a follow-up to a crewmate's running or idle task."
12. tool settle_task · task_id
    - Before: Task id
    - Mark: dropped; the parameter's name says it.
13. tool move_task
    - Before: Off a computer out of reach it refuses, saying what stays behind; leave_behind, only once the captain heard that and said yes, continues from the commit this computer holds.
    - After: Off a computer out of reach, leave_behind only on the captain's yes, as that guide says.
    - Mark: moved; the task-settings guide says "Off a computer out of reach move_task refuses, saying what stays behind; leave_behind, only once the captain heard that and said yes, continues from the commit this computer holds."
14. tool crew_status · task_id
    - Before: One task id; omit for the whole crew
    - Mark: dropped as a repeat; the tool still says "Fresh structured state of the crew - one task or all."
15. tool create_task · moment_tag
    - Before: With moment tag: a regular expression the tag's name must match, such as ^v[0-9]; never a predicted tag name.
    - After: With moment tag: a regular expression the tag's name must match; its rules: the outside-actions guide.
    - Mark: moved; the outside-actions guide says "moment_tag: a regular expression the tag's name must match, such as ^v[0-9]; never a predicted tag name."
16. tool create_task · moment_tag
    - Before: Refused when it does not compile.
    - Mark: moved; the outside-actions guide says it word for word.
17. tool update_task · captain_part
    - Before: On standing work you were woken about: what only the captain gives, recorded after a decision card naming it in task_id asks them: your own, or its crewmate's you revised or steered.
    - After: On standing work you were woken about: what only the captain gives, recorded once the card its wake names asks them.
    - Mark: dropped as a repeat; the standing-work wake already says "put that question to them on your own card naming it in task_id, or on its crewmate's card when one about it is up (revise that card with emit_card and its id, or steer the crewmate to ask it there), and record which with update_task captain_part".
18. tool update_task · captain_part
    - Before: The app counts the wakes before that card closes as answered and raises no card of its own while it is up.
    - Mark: dropped; it describes what the app does by itself and asks nothing.
19. tool update_task · from
    - Before: ... (as override's from); ...
    - After: ... (as override's from, the delivery guide); ...
    - Mark: kept; it follows the list of places to its new home.
20. tool update_task · override
    - Before: Captain's words (this turn's; or from: a card id, their reply or click there; crewmate-tab; standing, the recorded words, to add holds; or a heard direction of the task's project or everywhere by d: id, on any turn, ending when it is revised or retired) pass soft holds you judge, until as they mean, even unrefused; empty holds takes it back.
    - After: Captain's words pass soft holds you judge, until as they mean, even unrefused; empty holds takes it back. Which words, and from: the delivery guide.
    - Mark: moved; the delivery guide says "update_task override takes the captain's words: this turn's; or from: a card id, their reply or click there; crewmate-tab; standing, the recorded words, to add holds; or a heard direction of the task's project or everywhere by d: id, on any turn, ending when it is revised or retired."
21. tool link_tasks · from
    - Before: Edge's starting task (id or key)
    - Mark: dropped as a repeat; the tool still says "Record a typed edge between tasks (ids or keys)" and what `from` is for each kind.
22. tool link_tasks · to
    - Before: Edge's target task (id or key)
    - Mark: dropped as a repeat; the same words say what `to` is.
23. tool schedule_prompt
    - Before: To hear sooner: on_event for an event an integration announces; on_event <integration>/answer_changed to watch a read, ...; for what only a program on this computer sees, a crewmate's kept job running infinitary-axi note, heard on inbox/event_arrived.
    - After: For announced results, on_event; to watch anything else sooner, the outside-actions guide first.
    - Mark: moved; the outside-actions guide says it word for word.
24. tool schedule_prompt · event_waits_for
    - Before: With the event screen on, an event plainly not that skips your turn and is listed in the rule's history.
    - Mark: dropped; it describes what the app does by itself and asks nothing, and the wake of each delivered run names its Only if condition. The outside-actions guide still says it, though the field no longer points there.
25. tool open_work
    - Before: ...; search finds open and closed cards by words.
    - Mark: dropped as a repeat; the note beside open_cards still says "first run open_work search with a few distinctive words or word stems from their ask, unless they named a card_id: it lists open and closed cards".
26. tool correction_case · reach
    - Before: On offer, where the instruction applies, named on the card's question and its default Keep: a project's id, "everywhere" or "captain" (First mate only).
    - After: A project's id, "everywhere" or "captain" (First mate only).
    - Mark: dropped as a repeat; the flagged correction-review wake already says "Propose the reach by what the rule is about", and what each of the three covers.
27. tool correction_case · expectedRevision
    - Before: On offer, that kept direction's current revision.
    - Mark: dropped as a repeat; the field's name says it, inspect's keptDirections list each kept direction's id and revision, and the same wake says "offer its whole new wording with that directionId and expectedRevision".
28. tool app_state
    - Before: ... area answers them in full: schemas, current values, who may act (captainAllowed, firstmateAllowed); action answers one's schema, current value and who may act; ...
    - After: ... area answers them in full, action one: schemas, current values, who may act (captainAllowed, firstmateAllowed); ...
    - Mark: kept; the same three things for an area and for one action, said once.
29. tool personalize · evidence
    - Before: The captain's words that asked for this
    - Mark: dropped as a repeat; the tool still says "with evidence of their words".
30. tool personalize · surface
    - Before: A surface id from your-surfaces
    - Mark: dropped as a repeat; the tool still says "Name a surface by id from your-surfaces."

The same changes show in the call templates of the first mate's commands (`src/core/axi/seatTemplates.generated.txt`), which are written from these texts.
