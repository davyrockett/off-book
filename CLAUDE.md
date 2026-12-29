<!-- shared-preferences:start -->
## David's preferences (shared across all of David's apps)

This section is the same in every one of David's app repos. If David states a new general preference
(not specific to this app), add it here, in this file, and commit it. David's Mac copies it to the other repos.

**Who David is.** A guitar teacher and gigging guitarist (he/him) who builds personal and teaching apps with Claude.
Comfortable with tech but not a programmer: explain in plain words, skip jargon, keep replies short and
concrete. Likes to see things working: verify before saying "done".

**How the apps are built and hosted**
- Public web apps on GitHub Pages under the **davyrockett** GitHub account (never an Artifact or a hosted
  service). Live at `https://www.davyrockett.com/<repo>/` (since 2026-10-18; old
  `davyrockett.github.io` links redirect there). The website itself is the `davyrockett.github.io` repo.
- Each app: `index.html` (+ `app.js` / `styles.css` when bigger), `sw.js` service worker for offline use
  with an update banner, `manifest.webmanifest`, `icons/` drawn by `tools/make-icons.py`, a
  `Start <App>.command` for local testing on the Mac, and a README written for David.
- **`move.js`** (since 2026-10-17): every app loads `move.js` as its first script and lists it in `sw.js`
  `ASSETS`. It carries the app's settings over when the apps move from davyrockett.github.io to
  davyrockett.com (plan: `Claude Apps/move-to-davyrockett-com.md`; master copy `Claude Apps/tools/move.js`).
  Keep it; a new app gets a copy with `data-keep` set to its own localStorage key prefix.
- **`suite.js`** (since 2026-10-18): every app also loads `<script src="suite.js" defer></script>` (in `ASSETS` too).
  It shows an "All apps" button when the app was opened from David's app suite (www.davyrockett.com/apps, one Home
  Screen icon for everything; master copy `Claude Apps/tools/suite.js`). New apps get it too. If a new app syncs,
  add it to `SYNCED` in the website's `apps/launcher.js` so the suite's one access key reaches it.
- **`share.js`** (since 2026-10-19): Settings in every app has a **Share** section (the app's link, "Copy link",
  and "Share…" where the device can). Load `<script src="share.js" defer></script>` (in `ASSETS` too) and add a
  `data-share` block using the app's own classes (see `Claude Apps/tools/share.js`). First Frets has its own
  share section with a QR code instead.
- **Every change must bump the version** (`tools/bump.sh` where it exists, otherwise `VERSION` in `sw.js`
  and the matching app version). Without it, installed copies on phones never update.
- Settings (gear icon) always has **Appearance: Light / Dark / Auto** and **Check for updates**.
  Apps open in **Light** unless changed in Settings.
- Design follows David's First Frets app: warm off-white / dark-brown palette, bright orange accent (#F57C14; dark mode #FF9433; David tried his logo orange #E27039, too red) and
  davyrockett grey secondary text (#676767; dark mode #A3A3A3),
  Big Shoulders Display headings, Atkinson Hyperlegible body text, works well on a phone.
- Data lives on the device (localStorage / IndexedDB). Apps whose data must sync between phone and Mac
  use a separate `davyrockett/<app>-data` repo (`data.json`) and an access key pasted into Settings.
  Never commit keys, tokens or anything in `private/`.
- **Publish when done:** commit, push to `main`, and confirm the live site shows the new version.
  End with a brief summary of what changed. David's Mac pulls GitHub changes into its Dropbox copy
  automatically, so pushing is all that's needed.

**Taste**
- Labels and descriptions plain and descriptive. Jokes belong in names (e.g. "Page Fright"), not taglines.
- Keep screens uncluttered: show extra controls only when they're relevant.
- Nothing should jump around: when a control doesn't apply, grey it out in place rather than hiding it, and
  reserve space for things that appear, so other controls never shift.
- **Pop-ups close with a tap outside** (David, 2026-10-31): any settings sheet or pop-up closes when you tap or
  click outside it, and still keeps its own Close / Done button. Forms with typing ask "Discard your changes?" first.
- **No AI voices, ever:** no text-to-speech or synthesised singing in any app. Use written instructions on
  screen, and instrument or synth sounds for audio.
- Commit messages: a short, plain description of the change.
- When renaming or moving an app, keep the old address working with a redirect repo.

**New apps:** create the repo under davyrockett and turn on GitHub Pages; David's Mac downloads new
davyrockett repos into `~/Dropbox/Local/Claude Apps/` automatically. Give each new app its own CLAUDE.md
with this section (copy it from any other app) plus an "## This app" section.
Also add every new app to David's unlinked app list, **www.davyrockett.com/apps** (`apps/index.html` in the
website repo, `Claude Apps/website`): icon, name and one-line description, in the right group.
<!-- shared-preferences:end -->

## This app

Off Book: helps David memorize lyrics (and chord progressions) for shows and gigs. He "REALLY struggles with memorization";
his specific problem is **blanking on the start** of a line or verse (once going he's fine). First show: One Man, Two
Guvnors (Cygnet Theatre), band fully off book by **tech, Feb 12 2027**. Live: https://www.davyrockett.com/off-book/
Planned with David 2026-12-02 (Q&A, then mock-ups he approved: "Looks good, build it").

- **Lyrics are private.** They're copyrighted, so they never go in this public repo. Songs live in the PRIVATE
  `davyrockett/off-book-data` repo (`songs.json`, plus `outline.json` = section starts, pictures and key words) and
  progress in `progress.json` there. The app reads them with David's access key (`ob.sync-token`, or any other app's
  key on this site). `private/` (gitignored) holds a local `songs.json` used only when testing on the Mac.
- **Never retype lyrics by hand** (a session got flagged for that). They come out of David's chart PDFs:
  - OM2G full scores (`~/Dropbox/Local/Sheet Music/Musicals/OM2G/One Man Score/`): `tools/extract.py` (top lyric line
    of each system, chords, typed extra verses).
  - Lead sheets, i.e. MuseScore exports like the Elder Care charts (`~/Dropbox/Local/Resounding Joy/Elder Care/Charts/`):
    `tools/extract-ms.py` (syllables grouped by their shared `cm` origin, drawn hyphens, chords placed on the syllable
    under the note; a chord on a note tied over from the syllable before goes to that syllable, like "heart"). Row 1/row
    2 = the verses stacked for a repeat. Outline entries with `"format": "musescore"` say which syllables make each
    section (`take: [[row, from, to]]`), plus `fix` (chart typos), `join`/`nojoin`, `breaks`/`nobreak`, and
    `chordEdits` (David's pencil marks: `replace`, add, or `moveTo`).
  - `tools/build.py outline.json songs.json` (run in off-book-data) builds both kinds. A typed verse with extra lines at the
    end takes `tagChords` (one `[[chord, word], …]` per extra line; Colombina verse 7's are a guess, said in its note). Extract output lives in
    off-book-data/extract/ (private: it has the words).
  - Chords-over-words sheets (most Elder Care charts, iPad-printed text PDFs or scans): `tools/extract-sheet.py`
    (text PDFs: letter x from the font's widths via pypdf; scans: Apple text recognition through `tools/.bin/read-words
    --ocr`, built from `tools/read-words.swift`). One spec file per song in off-book-data/`specs/` (pulled in by
    `outline.json` `include`), `"format": "sheet"`: sections take `blocks` or `take: [[block, from, to]]`, plus `pics`,
    `story`, `chordsFrom`, `chordEdits`, `mergeUp`, `noChords`, `note`; song-level `fix`, `splitCaps`, `sentenceCase`.
    Repeats are sections with no lines (shown as pills).
  - Not done yet (2026-12-03): Elder Care charts that are printed music (MuseScore lead sheets needing take ranges,
    notation scans like Imagine/Misty/Moon River, lyric-less arrangements). Imagine has David's red handwritten chords.
- **Never show lyrics in the conversation** (David's sessions got flagged, 2026-12-03): don't print extract/build
  output with whole lines (`build.py outline.json songs.json none` prints nothing), look only at first words or
  syllable numbers, don't recall lyrics from memory, and write stories as short summaries in your own words, never
  quoting or closely paraphrasing lines.
- **Story + pictures** (David, 2026-12-02: "I think I might need more images and storytelling"): an outline section can
  have `pics` (one emoji per line) and `story` (a sentence or two in plain words that links the pictures). Shown on
  the story map (picture strip), the **Story** screen (story, then a picture + first word per line, tap for the line),
  the learn card, the Picture help level (one picture per line) and guitar mode. Section starts on the map show
  enough words to tell verses apart ("Hey Jude don't be…"). Hey Jude first; David then said "Do the rest of OM2G this
  way" (2026-12-03), so every OM2G section has them too (typed verses included; the other singers' lines get 🎶).
  Repeated lines share a picture (🍀 "Oh my luck", 🏞️ "rolling on", 🚂 "Brighton line") so the changing lines stand out.
- **Comic** (David, 2026-12-04, after trying story/fading/comic/memory-palace mock-ups on Frosty; he dropped the
  memory palace): song page → Comic. Small square panels, one per line that has **key words** (the words David marks as
  the ones he forgets, like on his highlighted chart), with that line's pictures and the key words in red; lines with
  no key words fold into the panel before (their first words in its corner). A mark with `up: true` keeps its key words and picture but shares the panel before
  (David, 2026-12-22: IOU's first 3 lines of each verse are one panel with all 3 words). A mark with `hide: true` leaves the line out of the memory views: comic, Story, map
  pictures, practice cards (used on Colombina River 2026-12-22 to show only lines 1 and 5 of each
  verse; David had every line put back 2026-12-28, so nothing is hidden now). The full-words page, chart and guitar mode still have every line; ✎ Edit shows hidden lines faded. Sections pack side by side. **Everything
  the other views do** (David, 2026-12-24: "do everything in comic view that can be done in other views"). Words, most help
  first: Full lines / Gaps / A b c / Key words / Hide key words / No words. Show: Chords (a row per panel; over the words
  wherever a line is written out; a chord carried over from the line before is in brackets) / Pictures / First words /
  Story. Per line / Per section. **Tap a panel** for its whole line(s), key words in red, popped up over that panel only;
  one at a time, nothing else moves, tap again or elsewhere to close. Tap a red section name for the section page.
  Chart, Listen, Guitar mode, Quiz and Learn sit at the bottom (`songLinks` / `songButtons`, shared with the song page);
  whatever is opened from the comic goes back to the comic (`goHome`). A new song-page feature belongs here too.
  **✎ Edit**: every line gets its own panel; tap one to tap-select
  its key words and add/remove emoji for each (or one picture for the whole line; empty = folds in).
  Stored in PRIVATE off-book-data `marks.json` (`songs → "sectionId/lineIndex" → keys: [{w, p}]`), synced like
  progress (pending edits merged on top of GitHub's copy). A line's marked pictures replace its `pic` **everywhere**
  (story map, Story, Picture help, guitar mode); the builder's picture stays as `pic0`. Frosty's key words came from David's highlighted chart.
  The OM2G songs got **guessed** key words (David chose "you guess, I fix", 2026-12-04): off-book-data
  `tools/key-guess.py <set or song ids>` picks each line's stand-out word and keeps the line's own picture (so
  other screens don't change; `tools/emoji-words.json` only for lines with none), repeats copy the first line, never touches lines already marked, prints counts only. Mock-ups live in gitignored `private/mockups/`.
- **Accent** (David, 2026-12-28: "show which words I need to change and how to say them phonetically"; OM2G only): the
  accent settled in a claude.ai chat is 1963 skiffle / early Beatles, working-class and cheeky, **light London by
  default** (dropped R, linking R before a vowel, rounded short O, "geh-oo" long O, crisp T, "ah" in can't/dance/ask,
  short flat A) with **Cockney** extras as a second level (dropped H, TH to F/V, "day" towards "die"). `accent.js` =
  dictionary of single words (public, so never phrases from a song) + the linking-R rule. **Accent guide** page
  (`songLinks`, so also in the comic): in the lines, or a word list by sound, and the light/cockney choice. **Every view
  that writes whole lines shows it** (David, same day): song page Whole lines, comic Full lines and tapped panels,
  Story, section, practice cards, guitar mode. One shared switch (`accent-on`, on by default), greyed out where whole
  words aren't showing. Accented words and spellings are **purple** (`--say`), David's "different color"; a key word that
  also changes is purple with an amber/red underline. A new OM2G song needs its missing words added. Spellings are Claude's, not
  checked by the show's director or dialect coach.
- **Editing pictures in every view** (David, 2026-12-28): `editButton` / `wireEdit` / `data-edit="section/line"` put the same
  line editor on the song page, Story, section page and practice cards (`state.picEdit`, off again when the view changes);
  guitar mode's Edit opens the current line. The section's own picture is `data-edit="n/sec"`, saved in `marks.json` as
  `"sectionId/sec": {p}`. Two extra fields on a line's mark: `nopic` (its picture was taken off; otherwise an empty one
  falls back to the builder's) and `pic` (a new picture for a line the comic folds away, so it stays folded).
- **Chart** (David: "for every song, I should be able to look at the full chart that you're pulling from"):
  `tools/charts.py outline.json` (in off-book-data) renders each song's `pdf` to page PNGs in off-book-data/charts/
  (colour, so pencil marks show), named with a hash, and records them as the song's `chart`. The app fetches them
  with the key and keeps them in the `ob-charts` cache (not `offbook-…`, which the service worker clears) for offline.
- **Sets:** `songs.json` has `sets` (One Man, Two Guvnors with its deadline; Elder Care; Holidays). A big set (no
  deadline, more than 8 songs) lists only the songs David has started, with a count, "All N songs" and a search box;
  charts are prefetched for offline only for the deadline set and started songs. The set with a deadline drives
  the pace and Today's new sections; other sets' songs get new sections from the song page ("Learn …") until the
  deadline set is all started. Songs show grouped by set.
- **What it drills:** for each sung section a "words" item and a "start" item (How does Verse 2 start?, shown after
  the last line of what came before), and one "chords" item per different progression in a song (chord changes in
  order, each with the word it lands on). Grades Missed / Shaky / Got it (honor system, David's choice). Spacing:
  boxes 0–6, back in 0/1/2/4/7/12/20 days; Shaky = tomorrow; Missed = again this session.
- **Fading help** (the core idea): Full → Gaps → first letters (A b c) → first word → Picture only (emoji + key words).
  The level follows how well an item is known; David can tap another level any time.
- **Today screen:** days until the deadline, Quick / Normal / Long (his time varies), what's in the session, songs with
  three bars (starts, words, chords). New sections per day = what's left ÷ (days to deadline − 7), at least 1.
- **Story map** per song: rows per verse "chapter", each section a card with picture, first words, key words, chords
  toggle; solos as dashed pills (his harmonica solo in amber). "Hide the words" + "Quiz me on this song".
  **Whole lines** writes every line out beside its picture (key words in amber, chords over the words when Chords is on) and
  **Pictures only** hides every word, section names too (David, 2026-12-24); turning one on turns the other off.
  Tap a card for the whole section with chords over the words. "Listen" opens Apple Music search (cast album is on
  Apple Music; a web app can't play it directly).
- **Guitar mode** (David: "I WILL sometimes have my guitar"): one line at a time, huge, that line's chords on top
  (with the chord carried over from before), help level button, tap right/left side or a Bluetooth page-turner
  (arrow / page / space keys) to move, Peek, screen kept on (Wake Lock), Missed/Shaky/Got it after each section.
- **Morning Today note:** the 8 AM task reads `progress.json` (its `summary`) and adds one Off Book line.
- **Look:** the dark stage look from the mock-ups (Fraunces headings, Inter text, amber words, teal chords), **Dark by
  default** because that's what David approved; Light/Auto in Settings. Emoji pictures (he likes emoji style).
- Practises on iPad (couch), phone (spare minutes) and sometimes with guitar. Not in the car.
- Later (David said): his solo/background-gig songs; a running-order drill (song → instrument → harmonica key) for OM2G.
  Backup vocals on other OM2G songs aren't in yet.
- **Publish:** `tools/bump.sh`, commit, push, check the live `sw.js` version. Test locally on port 8785
  (`Start Off Book.command`, or `off-book` in daily-practice's launch.json). localStorage keys start with `ob.`.
