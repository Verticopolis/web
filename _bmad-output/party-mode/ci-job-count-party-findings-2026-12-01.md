# Party findings: why web CI runs so many jobs (2026-12-01)

Owner question: "Why so many jobs?!" Owner then: "Take to a party." Room: Web
Game Room (Theo, Tess, Grumbal, Boundary, Priya, Juno), with Winston
(architect) and Amelia (developer) walking in. Mode: session.

## The numbers on the table

Measured on the head commit of web#2665 (2026-12-01, a quiet hour, so queue
waits are near zero), job run times from the Actions API and step times from
the job logs:

| Workflow | Jobs | Runner-min | Wall |
| --- | --- | --- | --- |
| Test CI | 17 (changes, lint and build, 4 test shards, test, e2e-serial, 8 e2e-general shards, e2e-general) | 52.8 | 7.8 min |
| PR screenshot drift-check | 10 (changes, resolve-image, 7 shoot, drift-gate) | 33.5 | 10.3 min |
| CodeQL | 2 | 2.2 | 1.4 min |
| Windows smoke | 1 | 4.0 | 4.1 min |
| Help site | 1 | 0.9 | 1.0 min |
| PR template | 1 | 0.2 | 0.3 min |
| **Total per push** | **32** | **93.6** | |

The org can run 20 jobs at once (GitHub Free for organizations; Team is 60).
One push to one PR asks for 32, so two threads pushing at once already queue.

Step times that matter:

- A unit shard spends about 20 s on setup and 30 to 64 s on tests (182 s of
  tests across the four). Lint, format, typecheck and build take 58 s. The
  `test` job then queued 2.3 min for a runner only to merge reports for 2 s.
- An e2e-general shard spends about 45 s on setup. Its spec time runs from 3
  to 6.3 min, because `src/tests/ci/e2eShardSeconds.json` is stale: four spec
  files (a11ySweep, dialogScroll, onboardingLandscape, phoneTier) are not in
  it at all, and the measured total grew from 1,677 s to 2,009 s. The
  largest spec file is desk.spec.ts at 182 s.
- A shoot job spends about 40 s on setup. Render time per job runs from 2.6
  to 6.6 min, because `SHARD_SECONDS` in `scripts/screenshot-shards.ts` is
  stale too: four shards (pocket-desk, pocket-title, desk-help, map-card) are
  unmeasured, and traffic-jump went from 46 s to 163 s. The 20 shards render
  for 1,617 s in all; the `features` shard alone takes 368 s.

## The round

🕸️ **Theo:** Thirty-two jobs for one push. We don't have a CI problem, we have
a seating problem. Twenty chairs, thirty-two people, and three threads walk in
at once.

⏱️ **Tess:** Before anyone proposes anything: the critical path today is
e2e-general shard 6 at 7.2 minutes on Test CI and the `features` shoot at 7.4
on the drift check. Any change that makes either longer on a quiet day is a
regression, and I want that bar written down before the first YAML edit.

😤 **Grumbal:** Fine. Then here's the scandal. Four unit shards plus a lint job
plus a merge job. Six runners. For three minutes of tests. And the merge job
sat in the queue for 2.3 minutes so it could run for two seconds.

🏗️ **Winston:** Every `needs` stage is a trip back to the queue. The unit lane
has three stages: changes, shards, merge. On a busy day each one costs a wait.
One job that runs lint, typecheck, the build and the whole Vitest run under
coverage is about four and a half minutes of work, well under the e2e path,
and it has one wait instead of two.

💻 **Amelia:** And it drops the blob reports and the merge step entirely.
`vitest run --coverage` with the floors in vite.config.ts is the same check
the merge applied. Fewer moving parts.

🌶️ **Boundary:** Two conditions. Every step runs on `!cancelled()`, so a lint
failure never hides a test failure; today they report side by side and that
must survive. And the prose lane, the failed-classifier path and the engine
package check all keep working. Same inputs, same verdicts.

😤 **Grumbal:** Agreed, and I'll take it. Next: e2e. Eight shards. Cut it to
five.

🕸️ **Theo:** Five makes a PR that doesn't touch pixels slower. With the refreshed
table, 2,009 s over five shards is 6.7 min of specs plus setup, about 7.5. Over
six it's 5.6 plus setup, about 6.4. Six is faster than today's 7.2 *and* frees
two runners.

⏱️ **Tess:** Today's 7.2 is mostly the stale table. Four spec files nobody
measured land wherever the planner guesses. Refresh it from this run's logs
first, then cut. My pre-registered bar: on the PR's own run the slowest
e2e-general shard is at or under 7.2 minutes of job time. Over it, we go to
seven shards, not back to eight.

📐 **Juno:** Somebody will say two workers per runner. The config already says
why not: two workers broke main once with a mobile gesture timeout.

😤 **Grumbal:** Nobody's saying it. I'm saying five.

🌐 **Priya:** I don't care how many boxes there are. I care that when a bug
bites me on my lunch break, the fix isn't stuck behind somebody's screenshot
queue. If six gets fixes out faster than five on a busy day, six.

🏗️ **Winston:** On a busy day the count matters more than the length. But Tess's
bar is quiet-day length, and six passes it. Six, with seven as the fallback.

🌶️ **Boundary:** The drift check has the same disease. Seven shoot jobs, render
times from 2.6 to 6.6 minutes, four shards unmeasured. 1,617 s in all, and
`features` alone is 368. With fresh seconds, five jobs puts `features` in a
job by itself at about 6.8 min with setup, and the other four near 5.9. That's
under today's 7.4.

⏱️ **Tess:** Same deal: slowest shoot job at or under 7.4 minutes on the PR's
own run, or six jobs.

📐 **Juno:** Splitting `features` would let it go lower still, but that moves
scenes between artifact folders. That's a gallery change with its own review,
not a number in this PR. Next lever if five misses.

😤 **Grumbal:** And `resolve-image`? A whole job to print a container tag.

🏗️ **Winston:** Three other workflows call that reusable capture
(update-visual-baselines, update-perf-baseline, and test.yml's comments point
at it). Folding it touches the baseline workflows for a 25-second job. Leave
it.

🕸️ **Theo:** Windows smoke is path-filtered, not required, and the only thing
that sees a backslash. Keep it. Main-push Test CI is what catches a merge that
went red on top of another one. Keep it.

🌐 **Priya:** And the thing nobody here can fix?

🏗️ **Winston:** The cap. GitHub Team raises the org from 20 concurrent jobs to
60. That's a spending call for the owner, not this room. We can say it's the
biggest single lever and leave it with him.

## Votes

1. **Unit lane in one `test` job** (lint, format, typecheck, build, change-note
   check and the whole Vitest run under coverage; every step on
   `!cancelled()`). For 8 (all), against 0. Removes `lint and build`, the four
   shards and the merge (6 jobs become 1).
2. **e2e-general: refresh `e2eShardSeconds.json`, then 6 shards.** 6 shards:
   6 (Theo, Tess, Winston, Amelia, Priya, Juno). 5 shards: 2 (Grumbal,
   Boundary). Two workers per runner: 0. Bar: slowest shard at or under 7.2
   min on the PR's run, else 7 shards.
3. **Drift check: refresh `SHARD_SECONDS`, then 5 shoot jobs.** For 8,
   against 0. Bar: slowest shoot job at or under 7.4 min, else 6.
4. **Keep as they are:** changes, resolve-image, e2e-serial, the e2e-general
   result job, drift-gate, Windows smoke, CodeQL, main-push Test CI. 8-0.
5. **Not now:** splitting the `features` screenshot shard (next lever if 5 shoot
   jobs miss the bar); merging the drift check into Test CI to share one
   `changes` job (too much risk to the approval flow for one job).
6. **Owner decision:** GitHub Team (60 concurrent jobs) is the biggest lever.
   The room recommends asking.

Expected result: a push with a render change goes from 32 jobs to 23 (Test CI
17 to 10, drift check 10 to 8), with no test, scene or check removed and no
required check renamed, so no ruleset change.

## The first run against the bars

The pull request's own run (Test CI 46765571894, drift check 46765572035)
missed both bars, so the fallbacks the round set apply:

- The one `test` job took 3.8 min (lint 11 s, format 12 s, typecheck 19 s,
  tests 161 s, build 7 s), under the browser suites, as planned.
- The slowest e2e-general shard took 8.9 min (bar 7.2), with 7.9 min of
  specs. overviewMap.spec.ts took 196 s against 120 s the run before, while
  the suite as a whole took 1,626 s against 2,009 s: a spec file's time swings
  by half from run to run.
- The slowest shoot jobs took 9.2 min (bar 7.4). traffic-jump rendered in
  270 s (138 s the run before) and misc in 244 s (123 s), while `features`
  dropped from 368 s to 179 s.

So the split tables now hold the mean of the measured runs instead of one
run (or the lower of two), and the counts move to the fallbacks: seven
e2e-general shards and six shoot jobs. A push with a render change asks for
25 jobs instead of 32.

## The second run

On the second run (Test CI 46767628952, drift check 46767629008) seven
e2e-general shards met the bar: 4.1 to 5.6 min, and Test CI took 6.1 min on
the clock. Six shoot jobs missed it again: the slowest took 8.0 min, with
showcase rendering in 261 s against 158 in the table. The round's ladder
stopped at six, so the shoot jobs stay at today's seven, packed from the
refreshed table. A push with a render change asks for 26 jobs instead of 32,
and the drift check took 8.9 min on the clock against 10.3 before.
Splitting the `features` shard is still the next lever for the drift check.
