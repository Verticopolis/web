# Party findings: what the analytics cannot answer yet (2026-12-22)

Room: Mary (analyst), John (product, asked to argue for adding less), Winston
(architect) and Sally (UX). Each answered alone first, then the room compared.
Mode: one round.

The ask: find the questions about the web game that today's events cannot
answer, and add only the real gaps. A gap is a question, or a planned
decision, that the current events cannot answer. Every new event names its
question and the decision it would change.

Facts on the table (PostHog, 30 days to 2026-12-22, production, this game):

- `version` is on every event, and no web row lacks `environment`.
- Campaign tags (`utm_source` and the rest) arrive, but only one outside site
  tags its links, so most visits read as direct.
- Getting Started sent nothing about its steps: no way to see where new
  players stop in the checklist.
- The data map left about ten `app_action` codes undocumented and still
  listed a field that was never sent (`divergence_reports`).

## What each proposal was, and the ruling

| Proposal | Question it answers | Ruling |
| --- | --- | --- |
| A. Getting Started step events (`coach_opened`, `coach_step`, `coach_closed`) | Where do new players stop in the checklist, and does a change to a step help? | Keep. `coach_opened` is the denominator; no timings or hint text. Shipped in #2769 |
| B. A tile of visits by source and how many reached real play | Which sources bring players who actually play? | Keep. Built from existing events, no new collection |
| C. A tile of release health by version | Did a release make visits, real play or errors better or worse? | Keep. Built from existing events |
| D. A weekly tile of store-button taps | Do taps track the store's own sales? | Cut. Seven taps in 60 days changes no decision, and a tile invites reading it as sales. Look again near 10 taps a week |
| E. Repair the saved catalog metrics the tiles lean on | Are B and C's numbers governed? | Keep, and do it first. Done; they wait on the owner's approval |
| F. A data map tidy | Can a reader find what every code means? | Keep. Document the missing codes and retire the planned field |
| G. Event proof for another consumer's packaged build | Do its events arrive once from the installed app? | Hand to that consumer's QA once its counts address lands |

John's case for less held on D and kept A small: no per-step seconds and no
hint text, and with few first-timers a week, show raw counts before any
percentage. Winston asked that the denominator be the opening itself
(`coach_opened`, with `replay`), since a device's `returning` bucket and the
checklist's own gate disagree whenever storage is cleared. Mary asked for the
same denominator so the funnel counts only visits where the checklist actually
opened.

## What still cannot be known

- Where a direct visit came from, unless the linking site tags its links.
- Anything about a player across devices: the game counts visits, never
  people.
- Getting Started numbers from before the release that ships #2769.
