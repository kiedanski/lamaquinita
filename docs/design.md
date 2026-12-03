# Design notes

## Why the rules are where they are

- **The instructions live in the project repo**, not in the routine's prompt. The prompt only
  says which file to follow, so changing how agents work is a reviewed PR like any other change.
- **poteto-mode for every card.** The board-loop skill asks for it explicitly rather than relying
  on pstack's routing hook, and a session without pstack blocks the card instead of quietly
  building it another way. `workflow.pstack: false` turns this off.
- **A person agrees to each merge, once.** Before the work: tick `Auto-merge`. After it: move
  the card to `Accepted` (or approve on GitHub, or say "merge" in a session). Agents do
  neither. `Accepted` is a column and not a second box because the board then shows what is
  agreed and not yet merged, and a drag is the gesture a board already teaches.
- **An agreement survives a mechanical fix.** A conflict or a failed check on a released PR is
  fixed by an agent and merged, with no new agreement. The checks and the review of the new
  head commit still gate the merge. Asking again is how accepted work came to wait for days.
- **Card ids, not URLs.** Notion links one page by several URL forms; PRs are matched to cards by
  the 32-hex page id.
- **Auto-merge checks GitHub, not the card's own notes.** No reviewer's latest decision may be
  "changes requested", and a project with a review bot names its status in
  `merge.requiredStatuses` (or sets `merge.requireReviewOnHead`). Neither is on by default: a
  project with no reviewer would otherwise never merge a released card. The merge call pins
  the head commit, so a push that lands between the check and the merge makes the merge fail.
  This closes the gap where a "request changes" pressed between a rework push and the agent's
  `Addressed` note could be merged over.
- **A block clears itself on rework.** `## Blocked` stops `Auto-merge`; the agent renames it to
  `## Blocked (resolved …)` when it picks the card up again, so a fixed card does not stay stuck.
- **Claims tolerate simultaneous runs.** Each run writes a timestamped `Claimed:` line, waits,
  re-reads, and the earliest claim wins. Losers mark theirs `Released` and move on.
- **A big feature is one card with parts, not many cards.** A feature split into nine cards,
  one PR each, stopped at each seam: a card could not start until another merged, and nothing
  told it when that happened. With the parts as checkboxes on one card there is one branch, one
  PR and one owner, the order between parts is the lead agent's job, and the boxes hold the
  progress when a run stops.
- **A parked card goes to `Review`, never to `To do` or `Backlog`.** `To do` means an agent
  will take it, so a card that waits for a person there is invisible, and the next run takes it
  and fails the same way. `Backlog` means nobody asked for it yet.
- **Incidents never fix themselves.** The incident routine investigates read-only and leaves the
  card in `Backlog`. A person decides what happens.
- **"Unknown" is not "no".** The stage detector reports a stage it could not check as unknown,
  and board sync never removes a stage for that reason.

## No dead ends

A card stops moving when its state has no owner, or when its owner is never told. The
board-loop skill has one table, "Who has the card", with an owner and a way out for each state,
and `tests/board-states.test.mjs` fails when a row has neither. The pickup's sweep applies the
table in every run. These are the stops it removes; each one happened on a real board.

| What happened | Why the card stayed | What moves it now |
|---|---|---|
| A person ticked `Auto-merge` while checks ran | The one run the tick started said "not yet", and no later run came | The run waits `merge.waitMinutes`; the scheduled run tries again |
| A released PR got a conflict with the default branch | The run wrote a line in the page and waited for a person to send the card back | The sweep returns the card to `To do` as rework: a conflict is work for an agent |
| A person wrote a review or a comment and left the card in `Review` | Only a card moved to `To do` was reworked | The sweep reads a person's words wherever they are and moves the card |
| An agent asked a question and put the card back in `To do` with a marker line | The card looked like work for an agent, and only a person could remove the marker | Questions park the card in `Review` with `Next step: Person: …`; an answer under them is enough |
| A card waited for another card to merge | Nobody removed the wait when that card merged | A `Waits for:` line, which the sweep clears |
| A run stopped while it built a card | Nothing takes a card from `In progress`, and it used one of the `maxInProgress` places for good | The sweep returns a claim older than `claimStaleHours` with no push |
| A person approved the PR on GitHub after the session ended | Only a live session listened for the approval | An approval on the head commit releases the PR, like the box |
| A person merged on GitHub | Only the sync routine moved the card, and it was not switched on | The sweep moves a merged card to `Done` |
| A card failed for the same reason in each run | It went back to `To do` each time | `maxAutoReturns`, then `Review` with `## Blocked` |
| The routine had only an API trigger | Each "a later run will…" above needs a later run | Setup says the schedule is required and how to check it |

What still waits for a person does so in one place, `Review`, and says so in a field the board
shows, `Next step`. The pickup's report starts with those cards.

Three rules came from the first review of these instructions, each a way the sweep would have
made a stop of its own: a review bot's comments are not a person's words (or each released PR
with a nit goes back for ever); a person's words are measured from the card's mark, not from
the start of the card (or old comments send a new card back); and a fix in `Accepted` does not
move the mark (or an objection written during the fix is merged over).

The second review added one more: a person's words on the PR count on any head commit and in
any form (a *Comment* review, a plain PR comment), because a person cannot give *Request
changes* on a PR opened from their own account. It follows that a comment always means "change
something". To say that the work is good, a person moves the card.

## Not yet verified

Stated plainly so nobody relies on these by accident:

- `deploy.sh` has only run against stand-in `aws` and `curl` commands (`tests/deploy.test.sh`).
  Least certain: the `--invoked-via-function-url` option to `aws lambda add-permission`. If it is
  wrong, the smoke check at the end of the script reports a 403.
- The claim protocol is instructions for agents; it has not been exercised by real simultaneous
  runs.
- `record-walkthrough.mjs` is tested with a fake page object, not with a real browser.
- Installing pstack in cloud sessions: through `.claude/settings.json` (`extraKnownMarketplaces`
  / `enabledPlugins`) and through `cloud-setup.sh` (`claude plugin marketplace add` /
  `claude plugin install`). Neither has been checked in a real cloud environment yet; the
  board-loop skill blocks the card if poteto-mode is missing, so a failure is visible.
- Nothing has run end to end (card → routine → PR → auto-merge → sync).
- The sweep is instructions for agents. No run has applied it yet. Least certain: how well a
  run tells a person's answer from an agent's text under `## Questions`, which rests on the
  `(agent, <time>)` line that ends each block an agent writes.

## Known limits

- Stage detection uses git ancestry. If changes reach a stage by cherry-pick rather than by
  merging or fast-forwarding, use `deployedShaCommand` with a commit that contains them, or the
  stage will read as not reached.
- The relay's debounce is per Lambda instance; under bursts two instances can each fire once.
- PRs that change only docs may not run your CI's checks (for example with `paths-ignore`), and
  then `Auto-merge` waits on "checks green". Make sure at least one check runs on every PR.
