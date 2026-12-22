---
title: Privacy
description: What Verticopolis counts, what it never collects, and where your saves live.
---

Verticopolis keeps a small, anonymous read on how the game is going: whether new players place their first facility, which Getting Started steps they finish or skip, how far towers climb the star ladder, which tools get used, which menu commands, buttons and windows get used (opened, moved, resized, minimized, maximized or closed) and in what order, whether the Bulletin's older messages get read, how often the Sponsor link is tapped and the window about our other game is opened, how smoothly the game runs (its frame rate and how long the simulation takes per game hour, next to the tower's population and the game speed), and whether returning players get further than first-timers. Those signals are worked out on your own device and sent as coarse, anonymous counts to our own site, which passes them on to PostHog, the analytics service we use, without your IP address. On their own they carry no cookie and nothing that could point back to you across visits; the one exception is play recordings, below, which happen only if you say OK. The page also sends anonymous page-visit counts (the name of the site that linked you here but never the page you came from, whether you landed on the game's main page, and any campaign tag in the link you followed), along with page performance metrics. Vercel, the service that hosts the game and this manual, also counts page views and measures how fast pages load on both, without cookies. On this manual it counts which pages are read and where a visit started: the place in the game you opened it from (such as the Help menu or a dialog's link), or simply that it came from outside the game. That is a fixed label, never the address of a page.

To see whether the game engine runs reliably, the game reports which engine started, whether you started playing, and a short code if the engine stopped. None of it identifies you.

Crash reports carry the technical details of the error and the same kind of anonymous totals. Before one is sent, the game takes out any name of yours it can find in it, such as a tower's name, a file's name or a facility's name, and puts `<player text>` in its place. If an error quotes part of a file the game couldn't read, that part is taken out too.

The game sets one cookie, and only after you pick a look in Options > Appearance: `vc_scheme`, which holds the name of that look (`standard`, `skyline` or `high_contrast`) and nothing else. Your browser sends it to every verticopolis.com address, and two of them read it: this manual, at help.verticopolis.com, and the engine's developer docs, at docs.verticopolis.com, so both can wear the same look when you visit them on their own. It never goes to anyone else, it lasts up to 400 days, and it is not used to count or recognize you.

This manual sets one more once your browser has saved it for offline reading: `vc_manual`, which holds the manual's address (`help.verticopolis.com`) and nothing else, so the game knows it can open the manual with no connection. It is shared with the game's address the same way, lasts up to 400 days, and is not used to recognize you. When the manual first sets it, it sends one count with no details, so we know how many devices saved the manual; clearing your cookies lets it send that count again.

To count how many players come back, the game keeps a short note in your browser's storage: the week you first played, the last day and week you played, and the day the note was started. The note itself never leaves your device. From that note, the game sends only the week you first played (or "earlier", if you played before the game kept the note), whether this is your first visit that day, and whether it is your first that week. The note lasts 13 months from the day it was started, however often you play, and then starts over. Clearing the site's data in your browser forgets it sooner. If your browser sends Global Privacy Control, the game deletes the note without reading it, keeps no new one, and sends none of these three things. The game's other anonymous counts are unchanged.

## Play recordings, only with your OK

About 20 seconds into your first game, a small window asks "Can we record how you play?" Nothing below happens unless you pick OK. No thanks, or closing the window, keeps everything as described above, and the game doesn't ask again. If your browser sends Global Privacy Control, the game takes that as No thanks and never asks.

If you pick OK:

- The game keeps one more cookie, named `ph_` followed by a code for our PostHog project and then `_posthog`. It holds a random visitor ID, the current recording's ID, the address of the first page you opened that visit, and PostHog's own settings for recording, so we can see when the same browser comes back. It belongs to verticopolis.com and its help and docs pages, one cookie for all of them, so the same browser reads as one visitor across them, and it lasts up to a year.
- The game records its windows, menus, buttons and clicks while you play, so we can watch where players get stuck. The tower itself is drawn on a canvas, which is left out of the recording. Anything you type is hidden, and any name of yours the game knows (a tower's, a file's or a facility's) is replaced before it is sent, in the text on screen and in the labels behind it alike.
- Recordings go from your browser, through our own analytics address (`e.gumlark.com`), to PostHog, the service we use to watch them. PostHog receives your IP address with each recording, as any website does. It is set to throw the address away instead of storing it, and the game asks it not to look up where you are. PostHog deletes each recording after 30 days.
- While a recording runs, the game's anonymous counts carry that recording's ID, so the counts and the recording line up.

To change your answer at any time, use Options > Share Play Recordings: a check means recordings are on. Turning it off stops recording right away and deletes the cookie. Your answer itself is kept in a small cookie named `vc-consent` that holds only `yes` or `no`. It is shared by verticopolis.com and its help and docs pages, so one answer covers them all, and it lasts a year. Your browser hands it to our own site with each page, as it does with any cookie, and it is never sent to PostHog. Clearing the site's cookies forgets it, and the game asks again.

This manual never records and sets no cookie of this kind.

## What we never do

There are no accounts and no ads: the game never asks for your name or email and keeps no profile. Without your OK to recordings, nothing we receive can tell who you are or tie one of your visits to another. Saves live in your own storage and leave your device only when you export them. The counts and recordings help decide what to improve; they are never sold or shared beyond the services named here.
