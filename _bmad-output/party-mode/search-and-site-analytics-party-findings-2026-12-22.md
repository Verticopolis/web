# Party: search repairs and analytics on every Verticopolis site (2026-12-22)

Room: Web Game Room, two rounds, each voice spawned on its own. Asked by the
owner, who also asked for this work to land in each repository's backlog and
for analytics on the help, docs and components sites, with every site linking
back properly and following the same cookie rules.

Input: the studio's search advice for its sites (gumlark.com, Verticopolis and
its other game), checked against `main` on 2026-12-22. It is advice, not the
owner's rulings.

Voices: Noor (privacy), Theo (web platform), Sally (UX), Wren (accessibility),
Mary (analyst), Grumbal (adversary), Priya (free web player).

## Rulings

| # | Advice | Ruling | Vote |
| - | ------ | ------ | ---- |
| 1 | Drop `/help` and `/help/changelog` from the game's site map (both forward to help.verticopolis.com, which has its own) | As advised | 7-0 |
| 2 | Game structured data: publisher Gumlark (`https://gumlark.com/#studio`) in place of a personal author, game id `https://verticopolis.com/#game`, a `WebSite` entry, no ratings | As advised | 7-0 |
| 3 | Help site structured data names the game at the help site's own address | Point it at `https://verticopolis.com/` with the same `#game` id | 7-0 |
| 4 | The page's intro reaches only screen readers and crawlers | Modified: keep one real `h1`; cut the hidden paragraph to the words the title screen already shows (its premise and its SimTower line), so the hidden text never says more than the page does. No new visible text, nothing in the boot cover (it is `aria-hidden` and removed) | 5 M, 1 R (Grumbal: no visible intro), 1 no view |
| 5 | Privacy page says counts go "to our own site" | Modified: say the relay passes counts on to PostHog without the visitor's IP; cover all four sites in one table (site, what is counted, what is kept in the browser, recording); every site links to it; it ships before the first new count from a new site | 6 M or A |
| 6 | "SimTower clone" in the title and description | Keep for now. The owner decides once Search Console has a named 28-day window, comparing `simtower` searches with the rest on clicks and impressions, against a threshold written down before looking. Today's title shapes those searches, so the data cannot prove what another title would win | 5 A, 2 no view |
| 7 | Three tiles and a random per-page-load `$session_id` | Modified: no per-page-load id (it splits "search, update reload, play" into two visits). See the split below | all M |
| sub | Analytics on help, docs and components through `e.gumlark.com`, as `$pageview` | Modified: through the game's existing relay (it already accepts every `*.verticopolis.com` origin and keeps the visitor's IP from PostHog), as a separate `site_page_view` event with a `site` label, so no game tile, old or new, counts a docs reader. Production host only, never a pull request preview. No cookies, no recordings, no posthog-js | 7 M |
| links | Every site links back properly | Help, docs and components: the title links to the game, plus one shared footer row (Play, Help, Docs, Components, Gumlark). Plain links: no `noreferrer`, no UTM tags between our own sites (they overwrite the real source). New footer words wait for the owner's OK | Theo, Noor |
| cookie | Every site follows the same cookie rules | One shared rule, not one shared cookie: only verticopolis.com asks, and only about play recordings; help, docs and components set no cookie and never record. A `.verticopolis.com` cookie would ride every request to every subdomain to carry an answer those sites cannot use | 3-0 in round 2, none against |

## The split on item 7

Round 1: Mary said no `$session_id` at all (`distinct_id` is already the
per-tab visit and survives a reload); Theo said a per-tab UUIDv7 in
`sessionStorage`, rotated after 30 idle minutes or 24 hours, so PostHog's
channel and session views work; Noor said per page load, memory only.

Round 2 the two swapped. Theo dropped his id ("Mary, you win") and wants the
recordings change to stay the only writer of `$session_id`. Mary took Theo's
id, with the recordings change reusing it, and warned that a session started
after 30 idle minutes has no `$pageview`, so its play loses its source. Noor
accepts the per-tab id only if PostHog needs it, with one writer, and
otherwise wants none.

Taken: no new `$session_id` now. The tiles count visits as distinct
`distinct_id`s and read the source from the first `$pageview` of each, which
PostHog's own channel view does not need for a HogQL tile. Revisit only if a
measure turns out to need PostHog's sessions table. Recorded dissent: Mary
(round 2).

The tiles, as the room settled them: production, web only, `site_page_view`
left out, each tile naming its window.

1. Visits from search engines and AI assistants, by source (a visit = a
   `distinct_id` whose first `$pageview` names one of them). A lower bound:
   an assistant that sends no referrer reads as direct.
2. Those visits that founded a tower (`new_game_started`), labeled "founded a
   tower", never "played": a player who reopens a saved tower does not send it.

The "first page of those visits" tile is dropped: the game keeps only `/`
as a landing path, so it would show one bar.

## Disagreements with the studio's advice

Two points differ from what the studio advised for all its sites, for the
studio to weigh:

- Other sites' page views go through each game's cookieless relay, not
  straight to `e.gumlark.com`: a browser posting there hands PostHog the
  visitor's IP, and the project keeps client IPs today.
- They use their own event name (`site_page_view`) with a `site` label, not
  `$pageview`: several older insights filter only `environment = production`
  and would start counting docs readers as players.

## Best lines

- Grumbal: "My bet: docs traffic quietly inflating game tiles."
- Wren: "The SVG wordmark is not a heading."
- Priya: "No banner, no nag, no tracking that grows behind my back."
- Noor: "Where does this byte end up?"

## Owner override (2026-12-22, after the party)

The owner replaced the party's address and cookie rulings for the help, docs and components sites: they track the same way as the game, through e.gumlark.com, behind the same OK / No thanks question, with one answer for every Verticopolis site. The rest stands: the `site_page_view` event with its `site` label, the two search tiles, and no random id for each page load. Nothing goes live on those sites until the owner has answered the question about IP addresses and the privacy page matches. Tracked in #2763.
