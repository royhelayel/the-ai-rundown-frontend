# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Before you touch anything: sync

This repo is edited from **two places** — this local clone, and a Claude project with
GitHub access. Neither one knows about the other's work until git moves it. So at the
**start of every session, before reading or editing any file**:

```bash
git fetch --all --prune
git status -sb
git branch -r --sort=-committerdate | head
```

Then report to Roy, before doing the requested work:
- **Behind origin/main** → `git pull` (fast-forward only; see below) and say what arrived.
- **A remote branch newer than main** → the web project opens PRs rather than pushing to
  main, so work can be sitting on a branch while main looks clean. Name the branch and ask
  whether it should be merged first. Do not start work that might conflict with it.
- **Diverged, or local uncommitted changes on top of remote ones** → stop and say so. Do
  not improvise a merge.

`pull.ff = only` is set locally in this repo, so `git pull` **fails loudly** when the
histories have diverged instead of quietly creating a merge commit. That failure is the
signal to stop and ask, not something to work around with `--no-ff` or a rebase.

**The rule that prevents the mess:** leave this side clean — committed *and pushed* — at
the end of a session, so the other side always starts from the truth. Verify the push
landed (`git status -sb` showing no "ahead"); a commit is not a push.

## Commands

```bash
npm start        # dev server at http://localhost:3000
npm run build    # production build → /build
npm test         # Jest in watch mode
npm test -- --watchAll=false  # single test run (CI)
```

## Environment variables

Copy these into `src/.env.local` (already gitignored):

```
REACT_APP_SUPABASE_URL=
REACT_APP_SUPABASE_ANON_KEY=
REACT_APP_BACKEND_URL=http://localhost:3001
```

`REACT_APP_BACKEND_URL` defaults to `http://localhost:3001` if absent. The backend is a separate service — this repo is frontend only.

## Architecture

**Entry point:** `src/App.js` holds only the router: a single `<Route path="/*">` renders `TheAIRundown` (`src/TheAIRundown.jsx`), which owns all global state, passes props down, and matches `location.pathname` itself to decide what to show. Its pieces live alongside it:
- `src/audio/`: the TTS narration engine (`narrationEngine.js`), player transport (`playbackControls.js`), play-from-a-feed actions (`playActions.js`) and narration text helpers
- `src/data/`: data-fetching hooks (completed slots, briefing feed, period recaps, saves feeds, heartbeat)
- `src/lib/`: pure helpers (story parsing, the day cache, UAE time, the Supabase client, `BACKEND_URL`)
- `src/views/`: large screens split out of the main render (Settings, sign-in modal, Swipe reader, category recap)

The `create*` functions in `src/audio/` are called once per render with that render's state, and the `src/data/` hooks are called where their code used to sit inline, so hook order is unchanged. When one of them needs a new piece of state, add it to both the call site and the function's parameters.

**URL structure:**
- `/` — All News (BriefingFeed + CategoryRow list)
- `/my-feed` — MyFeedTab (personalized feed + reading challenge)
- `/popular` — PopularTab
- `/important` — ImportantTab (the "Interesting" picks)
- `/saved` — MySavesTab
- `/listen` — Listen mode
- `/settings` — settings panel (rendered inline, not a separate page)
- `/profile/:username` — ProfilePage
- `/category/:name` — CategoryView
- `/category/:name/briefing` — CategoryBriefing
- `/category/:name/story/:index` — StoryReader

**Data flow:** `TheAIRundown` and the hooks in `src/data/` fetch news from the Supabase `news_summaries` table, mostly through `/api/news` (`api/news.js`, a Vercel serverless function that edge-caches the reads), though a few reads still query Supabase directly. It passes `briefingData` (keyed by category name) down to every tab component. Audio narration (`src/audio/`) plays through `Audio` elements fed by `/api/tts-stream` on the backend.

**Listening/gamification:** `src/hooks/useListenHistory.js` tracks per-story listen history in `localStorage` (key: `rundown_listen_history[_userId]`). `computeGamifiedStats()` is a pure function that derives streaks, category progress, and badge tiers from that history — it is called in `TheAIRundown.jsx` via `useMemo` and the results are passed down to tabs as `gamifiedStats`.

**Read tracking:** `handleMarkRead` in `TheAIRundown.jsx` fires when a user opens a story card. It posts to `/api/metrics/track` with `eventType: 'story_read'` for analytics, separate from the listen history.

**Auth:** Magic-link / password auth via Supabase. User object is stored in `localStorage` as `newsdigest_user` and rehydrated on load. Guest users (no auth) can access all tabs; some features (custom categories, saved feeds) require login.

**Design tokens:** `src/theme.js` exports `CATEGORY_COLORS`, `CATEGORY_IMAGES`, and gradient helpers. `src/utils.js` exports `readTime()` and `formatDuration()`. Components define their own local color objects (usually named `light` or `dark`) inline rather than importing a shared design system.

**Mockups:** `category-mock.html`, `panels-mock.html` and `right-pane-mock.html` in the repo root are static HTML mockups used to prototype UI states. They are not part of the React app build — open them directly in a browser for design reference.

**Tests:** unit tests sit next to the code they cover (`src/utils.test.js`, `src/hooks/useListenHistory.test.js`) and exercise the pure helpers. `src/App.test.js` renders the whole app as a guest with Supabase and `fetch` stubbed, as a smoke test. It also maps `react-router-dom` to its CommonJS build, because the Jest in react-scripts 5 can't resolve react-router v7.

## Current design direction (My Feed)

- The reading challenge widget lives on **My Feed only** — not on Popular or Important. Popular/Important are discovery tabs; My Feed is the daily habit tab. Do not suggest splitting the challenge to a separate page.
- My Feed has two states:
  - **Default (expanded):** Challenge cards + Today's Briefing progress card, then stories below.
  - **Scrolled (compact sticky bar):** Collapses to a slim bar showing **Today's Briefing only** — a mini ring (X of 8) + segmented progress bar. No challenge badge pills in the compact state.

## Daily listening programme (2026-10-25)

Listen defaults to `Daily` for first-time listeners and remembers the summary choice for returning users.
Headlines retain the same complete story summaries as Read, played in topic order through a snapshot queue. The shared summary selector is a compact, horizontally scrollable text strip with a
topic-colored selected underline. It offers Headlines, Daily recap, Last week and Last month in both
Listen and Read. Read recaps use /recaps with continuous text and a two-choice Listen/Read
bar; Headlines retain Swipe/Scroll. Latest/Popular/Interesting is a dropdown for Headlines
only. Daily recaps are generated and checked separately in the backend. Session introductions and category transitions
are separate clips, never embedded in story summaries; manual mid-topic starts do not get a
false category transition. Do not impose the browsing batch limit on the programme queue.

## Audio programme progress (2026-10-27)

`useAudioProgramme` persists edition/topic/content-signature position, unique played intervals and speed.
`HTMLMediaElement.played` supplies recorded-audio coverage; seek position alone never earns credit.
Browser speech uses delivered word boundaries (or completion of the actual utterance). A recap is
completed at **70% unique coverage**. Replays union intervals rather than adding duplicate time.
A Daily mix qualifies when all its available topics meet that threshold. Listening is stored separately
from headline reads and can satisfy a day in the six-day weekly challenge. Missing topics are disclosed.
Guest progress stays on the device. Signed-in progress syncs to the backend `/api/audio-progress`
using the verified Supabase session. Account scopes stay separate. `Continue listening` restores the
saved edition, topic, speed and position; changed recap text starts from the beginning with a message.
Media Session maps native play/pause/next/previous/seek where supported; external pauses update the UI.
Programme openings include the selected edition date. The approved Option A sound mark is enabled
at the start and end of a radio mix via `programmeSounds.js`. It is synthesized locally, plays
at its original pitch/speed through the existing unlocked audio element, and never counts
toward recap coverage. Optional cue failures continue into the narration. Resuming skips the
opening; category transitions remain spoken. No background music or per-story chime.

## Animated Listen recaps (2026-10-29)

Listen renders `AnimatedRecap` for Daily/Weekly/Monthly recaps; Read keeps the complete text.
The illustrations are native vector/CSS scenes driven by the existing narration progress and
speech character boundaries, not independently streamed MP4s. No extra TTS, model or video
rendering calls are needed. `recapScenes.js` uses only literal recap facts and source maps
whose full text matches the recording. Corrected text invalidates old maps; do not guess
sentence-level attributions. Unknown content uses a neutral editorial illustration.

Animation on/off persists as `radionews_recap_animation`. Data-saving/reduced-motion device
preferences are respected by default; background/disabled scenes do not run a visual clock.
The toggle never owns or restarts audio. Speed, seeking, 70% coverage, topic transitions and
the end-of-mix completion stay with the existing programme. Recaps start with the news,
without a repeated spoken introduction. Same-length text corrections change the programme
signature, stop the old recording and ask the listener to play the latest version.

The card's outlet button snapshots the current update into `RecapSourcesSheet`; `more` opens
its complete text. Missing mappings retain a clearly labelled all-topic sources list. Daily
Interesting actions resolve the original headline back to the actual story, not the recap
pseudo-story. Keep sources and player controls visible at compact phone heights.

## Unified briefing experience (2026-10-29)

The main entry now opens the unified `/listen` experience, without the bottom Listen/Read
selector. `BottomNav` uses `utilitiesOnly` with the transport in its center slot; account and
challenge remain at the ends. Default audio is cued silently, and Play starts it.
`Headlines` remains the storage/engine value but is labelled **Full brief**; `Daily` is labelled
**Quick brief**, followed by Last week and Last month. Do not rename persisted engine values.

`AnimatedRecap` supports three presentations: animated audio, complete transcript/audio when
animation is off, and vertically swipeable text when Read is chosen. Read pauses the existing
engine; Listen restores the same position unless the reader deliberately selects a different
update. Animation preferences remain independent of reading. Date/topic/brief changes must
not start audio while reading. Old `/recaps` URLs redirect to this page in reading mode.
Reading quick/period recaps does not mark all their full headline summaries as read.

## Contextual recap graphics (2026-10-29)

Generic number scenes must always retain the complete reported sentence that explains the
figure. Never display an isolated extracted number as the entire graphic. Short-height cards
prioritise the factual context over large numerals. Qualitative stories use the actual
reported sentence with a quiet transition instead of a decorative newspaper. Waxcap discoveries
with an explicit species count use a labelled fungi motif; its three mushroom shapes are
illustrative, not a quantitative count. Keep qualifiers and uncertainty; do not invent charts,
changes, locations or comparisons from limited source material.

## Home typography hierarchy (2026-10-30)

Roy clarified that streamlining means a clear hierarchy and removing unnecessary near-
duplicate sizes, not forcing all elements into four sizes. `HomeTypography.css` and
`homeTypography.js` define roles: 12px metadata, 14px secondary controls/sources, 16px primary
navigation and short audio captions, 18px sustained reading copy, 20px sheet titles,
24px compact animated-card headlines, and 28px reading/transcript headlines. 40px is for
illustrated statistics only. A given home presentation uses only the roles it needs.
The approved 17px wordmark remains independent. Use rem so Normal/Large settings scale
content together. Keep 44px action targets even for small supporting labels. Source and
more buttons must retain their role against the later `.rn-btn { font: inherit }` reset;
use scoped specificity rather than changing the global reset or adding `!important`.

## Generated per-update drawings (2026-10-29)

`useStoryAnimations` performs read-only cached lookups by exact normalized narration text.
It loads the current/next update only while animation is enabled and visible. Off, Read,
and hidden pages make no animation lookups. `GeneratedStoryAnimation` renders only
bounded vector primitives and numeric keyframes, never model code or external images.
Device reduced-motion freezes the drawing; seeking forwards/backwards uses audio phase.

The backend supplies an editorially authored October 27 English edition: 162 quick
updates and 183 full summaries. No paid generation API was used. On a valid exact-text
plan the new renderer replaces the previous illustration. Older editions, other languages,
period recaps, missing records and network failures retain their existing visual behavior
so a partial art rollout cannot blank working cards. Do not claim those older visuals are
newly generated. Future news needs new reviewed drawings; paid Anthropic generation remains
disabled. Keep the role-based typography hierarchy described above.

## Story-by-story Quick and Full briefs (2026-10-30)

Quick (`Daily`) now queues each checked recap update as an independent short narration;
Full (`Headlines`) keeps the existing longer summaries. `radioSnapshot` uses the exact
matching attribution map via `buildRecapScenes`, retaining its headline/outlets. Stale maps
fall back to sentence updates without inventing source associations. Weekly/monthly stay
topic recordings. No news rewriting or animation generation is involved.

`_quickRecap` retains the original complete recap text, fixed spoken-content spans, and
source stories. Playback uses the existing per-text TTS/cache/fallback pipeline, including
current/next prefetch. Progress and sync retain the parent recap key; only actual played
clip intervals map onto its fixed spans. Skips/seeks earn nothing, and the 70% threshold
still applies to the parent recap across all short clips. Resume maps parent position
back to the correct clip/local seek. Unchanged topics finishing a refresh cannot restart
the active clip. Memoized recap rows/queues avoid rebuilding every update on audio ticks.

The unified Listen card handles horizontal pointer swipes: left next, right previous,
with the existing smooth slide and player buttons. Short/vertical/diagonal gestures,
button/link drags, and gestures on the player scrubber do not change stories. Read retains
vertical navigation. Pointer cancellation restores the card; rapid inputs are guarded and
pending slide callbacks are cancelled on story/topic/date/type changes. Pinch zoom and
reduced motion remain supported. Boundaries cross available topics without wrapping.
Paused navigation stays paused and keeps native playback controls usable. Switching Quick
and Full keeps the same headline when both include it. Late skipped-clip audio responses
cannot reset current loading state. Existing speed persistence remains in force.

## Restore explainer motion (2026-10-30)

Roy preferred the earlier Microsoft animation to the basic vector pairs. Source-supported
explainer scenes now have priority over cached drawings: workforce shares, horizontal TV
video, blocked sandbox transfers, counted waxcap discoveries and reported phone damage/
replacement. `hasExplainerMotion` deliberately excludes isolated figures, ordinary text,
and a generic device with no supported action. A cached pair must not override a richer
scene. No extra generation API is involved.

Microsoft's workforce grid uses staged row arrival and sequential highlighting of the
reported share; 100 symbols represent the complete workforce, not 100 employees. Literal
employee counts/qualifiers stay visible. Generic reviewed drawings use a source-cued
storyboard: the hero enters, moves aside and the supporting object reveals. Do not invent
connecting arrows, charts, relationships or numeric trends. All animation uses narration
phase, so pause holds its frame and seeking runs reversibly. Reduced motion shows a static
completed illustration. Typography, independent Quick/Full recordings, source links,
horizontal audio gestures and 70% progress behavior are unchanged.


## Home refinements and listening selections (2026-10-30)

Topic/brief navigation is now 14px (rem-scaled), separate from 16px audio captions.
Topic action targets remain 44px. The brief strip takes remaining row width; Relevant/
Popular/Interesting occupies the right of that same row in all four periods. Relevant
retains storage id `latest`; `radionews_listen_lens` remembers the selection. Relevant
uses the chosen topic mix; discovery selections show matching available topics. They
reuse existing read/interest signals, filter/rank exact Quick attribution groups or
Full headlines, and keep verified text/outlets intact. Weekly/monthly stay whole-topic
recordings ranked only by their matching original source headlines. No made-up grouping
or generation calls. Empty selections explain themselves and disable Play. Selection
changes cue silently, keep Read mode and reset the old feed cursor. Ranked active queues
stay stable as engagement changes, but corrected current recording text invalidates them.
Parent recap completion spans and the 70% actual-played threshold are preserved.

Animations moved from the card to Settings > Preferences, persisted under the existing
`radionews_recap_animation` key. `useAnimationPreference` synchronizes mounted consumers,
same-tab settings changes and other-tab storage events. Off retains text/audio; Read
remains independent. Reduced-motion/data-saving defaults are unchanged. The on-card
Read/Listen action is a quiet 14px regular text action; Settings uses a gear.

Animated captions are complete reported sentences, switching at narration progress/
speech boundaries, including reverse seeks. There is no animated-caption `more` action
or two-line clamp; long sentences can scroll in a bounded caption area while sources
and transport remain accessible. Reader overflow still has its own full-text action.
Animated headlines allow three lines when space permits. The original signed-in story
Read/New/Unread badge is restored beside the topic in all presentations. Quick status
resolves original headlines; reading a short recap never marks the Full summary read.
Unmapped/period recaps do not fabricate a read status.

## Approved story-led scenes (2026-10-30)

Roy approved the four motion studies and explicitly wants the SAME illustration/sequence
for Quick and Full. Integrated Keystone inventory/key theft, Phobos sample mission, Brazil
runoff results and iPhone Lockdown Mode. `storyLedAnimations` resolves eight exact reviewed
texts to four shared scenes; phrase anchors map each version's narration phase into the
same storyboard. The existing clock, browser speech boundaries and audio engine remain
owners of timing. No looping or new generation/TTS/video requests. Corrections invalidate
exact-text records; never guess based on a topic/keyword and show stale numbers.

Shared underlying-story facts are supplied by the reviewed Quick/Full pair. The Keystone
label says affected units/planned destruction, preserving the Full version's future tense.
The Phobos future actions remain planned/expected and explicitly not to scale. Reuse of
one illustration must not invent details in either script. Microsoft/workforce, cracked
phones, Instagram and other previous approved explainers retain their priority.

The new renderer precedes generic drawing lookups. Pause holds its phase, reverse seeks
rewind, reduced motion shows a completed static composition, Settings Off shows text/audio,
and Read/sources/Interesting/read status remain unchanged. Theme colors inherit existing
category/card variables. Compact SVG viewBox and minimum label size preserve phone legibility;
Phobos has a 12px DOM scale note. Story-led audio cards reserve 430px minimum within the
existing scrolling content area, keeping the bottom transport fixed. Captions reset their
scroll position when the narrated sentence changes. The wider edition still retains its
existing artwork outside these four reviewed storyboards; do not claim all345 were redone.

Phone QA: the four animated cards use concise story headings and tighter internal gaps to
reserve space for the complete current sentence and artwork. Read and Sources retain the
complete original headlines; shared Quick/Full artwork is unchanged.

## Limited staged-motion rollout (2026-10-31)

Roy approved deploying the three motion review samples. Exact 30 Oct World Full scripts
(Binance, Hong Kong fire accountability, China party expulsions) resolve locally through
`stagedFor` before generic drawings. Their bundled validated plans share the pilot renderer
and use existing narration phase, no visual playback timer or API generation. Corrections
invalidate exact matches. Off, Read, reduced motion, sources and progress tracking retain
existing behavior. No Quick recap exists for this edition; do not fabricate an alias.
Independent automated image rejections remain historical evidence; user approval is a
limited rollout, not certification of the remaining nine stories or ongoing generation.

## Daily Haiku Remotion rollout (2026-10-31)

World News and Business only initially. `useDailyMotion` reads cached manifests scoped by
category/day/language/exact narration text; it never creates an animation. Eligible daily
Quick and Full scenes can resolve to the same saved Remotion asset, with explicit alias
phase ranges. Corrections invalidate exact-text lookups. The existing illustration
selection lock prevents a late result rearranging an active narration.

Generated code is never evaluated in the host app. `RemoteRemotion` mounts a sandboxed
cross-origin iframe for the current scene only, with no same-origin permission. The
backend supplies checked, compiled code and a cached shared Remotion Player runtime;
iframe CSP blocks network/media/other assets. Narration phase messages seek a paused
Player; it never owns audio. Frame window/id checks reject unrelated messages. Read,
Settings Off, hidden tabs and offscreen cards unload it. Load errors/timeouts retain
text/audio and sources. Daily lookups are disabled for weekly/monthly recaps.

The category allowlist in useDailyMotion currently mirrors the backend's limited rollout;
update both when Roy enables more topics. Backend daily-motion/README.md documents the
worker, durable caches/claims, one repair limit, and reserved daily cost ceiling. Do not
re-enable the old shape/JSON generator or consumer-triggered generation.

## Generated illustration presentation

RemoteRemotion frame URLs include presentation epoch v=2 so cached frame HTML can pick
up shared readability styles without regenerating paid artwork. Neutral SVG text remains
high contrast; the iframe blends with the topic card in light mode and uses inverted
screen blending in dark/system-dark mode. One visible sandboxed Player remains the limit.

## Open editorial Listen layout (2026-10-31)

Roy approved the Editorial mock: unwrapped story on the page, text topic tabs, a compact
brief strip with edition date alongside, Relevant/Popular/Interesting and Settings in the
masthead. `/listen` uses scoped `EditorialListen.css`; other reading routes retain their
existing navigation. The same playback engine, source sheet, Read mode, animation lookup,
read status, topic picker and challenge sheet remain. Transport now lives beneath the
story; BottomNav's `editorial` variant shows a small labelled challenge progress track
instead of utility circles. Do not reintroduce the Listen/Read bottom selector.
Inter is self-hosted from the existing public font; headlines are 32px, captions 18px,
navigation 14px and metadata/sources 12px, with rem sizing and compact-height adjustments.

## Grouped briefing controls (2026-10-31)

Roy approved the Two pickers mock. Unified Listen now uses GroupedBriefingHeader:
Topic and brief are text triggers on one row. The topic sheet owns Relevant/Popular/
Interesting, available topics and Customise your mix (existing sign-in gate). The brief
sheet keeps the existing Daily/Headlines/Weekly/Monthly engine ids. Overflow holds
settings, speed, repeat and Continue listening. Date sits beside the story label and
opens a portal sheet, so it cannot be clipped by the animated story container.
Read/Listen moves into the player dock beside transport and compact challenge progress;
it calls AnimatedRecap's imperative changeReading method to preserve deliberate reader
navigation and audio position. Read status uses a quiet check; other reading screens
keep their previous badges. Topic/brief/date sheets animate out before applying changes,
trap focus and support Escape. Existing source attribution and playback stay unchanged.
The animation stage now wins the later remote-scene CSS rule that previously allowed
it to collapse to ~16px. Reserve 180px (150px on short screens), up to 230px, and keep
long content scrollable rather than hiding reporting links. Do not undo this specificity.

## Typography and header polish (2026-11-01)

Read and Listen share --rn-editorial-headline/--rn-editorial-copy, including narrow and
short viewport breakpoints. Topic trigger uses the previous 12px uppercase eyebrow
style; the repeated topic row is removed from unified stories. Date now lives at the
right of the topic/brief picker row, including loading and empty states. Quiet Read/
Unread/New status lives beside reporting links. Guest session reads now trigger a
render so that status updates immediately; this does not add guest history or metrics.
Light paper is restored to warm ivory #f7f6eb; dark mode retains its existing palette.

## Swipe ownership and reading progress gutter (2026-11-01)

Unified briefings now add rn-briefing-gestures to html while mounted, suppressing root
overscroll/pull-to-refresh and restoring normal document behavior on exit. Touch input
uses useStorySwipeTouch with a native non-passive touchmove listener, early direction
locking, and boundary containment. Vertical drags remain native when an inner text or
briefing scroller can consume them. Controls are excluded; multi-touch cancels the
custom gesture without cancelling pinch zoom. Mouse/pen keep the existing pointer path;
touch pointers are excluded from it to prevent duplicate navigation. Gesture listeners
reattach when the keyed story changes and clean up on Read/route/loading changes.
Read progress remains vertical and tappable, but is a sibling of the reader in the
outer right gutter. Unified text no longer reserves 15px for it; 14px pill slots replace
the previous 22px slots. The story allows gutter overflow only in Read mode.

## Reading swipe motion (2026-11-01)

Reading text follows vertical pointer drags, then exits over160ms before selecting the
next update. Incoming text travels from the matching top/bottom edge over300ms. Sources,
progress rail and player remain still. Keyboard, wheel, Next and pill taps share the same
navigation path; short/diagonal/boundary drags spring back. Reduced motion switches
immediately. A pending exit is cancelled on unmount or returning to Listen so it cannot
change an unrelated topic/date/mode. FullPlayer passes the external story direction into
new reader instances, since each headline remounts AnimatedRecap.
The backend also reconciles the latest published English World edition at startup,
within existing job/dollar limits. Ready assets are reused; same-signature failed reviews
and budget rejections are not retried. Changed evidence still requires a new review.

A verified daily Remotion scene can fill an empty presentation even when its lookup
finishes after Play. Once any illustration is selected, playback and pause keep it stable.
Read mode still does not adopt artwork until returning to Listen.

## Larger Listen artwork and one-line captions (2026-11-01)

Editorial Listen no longer fixes its artwork at 150/200px. The stage grows into the
remaining story space, with a 220px minimum (180px on short screens), no maximum,
and 12px of additional width on each side. Sources and the player remain outside
the story scroller. NarratedCaption measures each sentence at the current font and
width, displays one fitted line, and advances through its literal words using the
existing narration position. It refits after resizing/font loading, supports reverse
seeking, and never changes the spoken script. Read and animation-off transcripts
retain complete text. Missing artwork keeps its existing text fallback.

## Quiet resume on reopening (2026-11-01)

Playback failures persist progress without the “Playback stopped” banner. A device-local,
account-scoped cursor also tracks Full briefs independently of recap coverage. It saves
the exact clip headline/content signature, topic, edition, summary type, lens, local audio
fraction, duration and speed. Quick clip offsets remain separate from whole-recap coverage.
On initial /listen load, restore the recent unfinished cursor silently into a paused player;
Play starts from that position. No autoplay or extra resume banner. Legacy recap records
remain resumable. Changed text starts at zero; expired/unavailable content is not seeked.
Restore runs once per account after auth/data are ready. Seeking before Play updates the
pending position without loading audio or earning listening credit. Resume never changes
the 70% actual-played coverage rule or mixes account histories.

## Shared horizontal navigation (2026-11-01)

Listen and Read use left=next, right=previous. Read drag-follow, exit/entry,
keyboard arrows and horizontal trackpad input follow this axis. Vertical input
no longer changes reading stories. Editorial progress pills sit above the headline
in both modes, using a wider active pill. Listen story pills select the external
story through existing playback navigation; period-recap pills are indicators.

Illustration loading: FullPlayer resolves up to16 topic manifests in advance and decodes
current + five upcoming + previous artwork. useDailyMotion shares overlapping requests
by text across the player/card and never generates artwork. Signed media URLs are accepted
only for this project's approved paper-v1/ images, with the backend route as fallback.
The December14 trial has53 unavailable artworks (withheld/budget/failed); loading fixes
must not enable paid generation or show rejected candidates to fill those gaps.
Illustration readiness controls layout: keep the full readable story while its image
is pending or failed, and reserve the stage only when decoded/preloaded or onLoad ready.
A refreshed signed URL reuses the immutable artwork's existing cached URL. Caption wrapping
balances short final lines so a place name is not stranded. Regression tests cover slow
loads, failures, signed-URL refresh and the Manchester caption tail.
