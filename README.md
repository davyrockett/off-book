# Off Book

Gets the words (and chords) of your songs into your head, a few minutes a day. Made for One Man, Two Guvnors
(off book by tech, Feb 12 2027), and for more songs later.

Live: https://www.davyrockett.com/off-book/

## Using it

- **Today**: pick **Quick**, **Normal** or **Long** for how much time you have, then **Start**. Each session mixes
  the things you're shaky on with one new section (more if the deadline needs it).
- **The cards**: say or sing it (in your head is fine), tap to check, then mark **Missed**, **Shaky** or **Got it**.
  - *How does Verse 2 start?* shows the last line you sang before it. This is the one for blanking on starts.
  - *Sing Verse 2* shows the whole section with less help each time: Full, Gaps, first letters (A b c),
    first word, then just the picture. Tap a help level to change it for that card.
  - *Chords for Verse 1*: tap the chord changes in order. Each one shows the word it lands on.
- **Songs**: tap a song for its **story map**: each verse as a picture with its first words and key words, solos in
  between. Look at it, tap **Hide the words**, and test yourself. Tap a verse to see all its words with chords.
  **Listen** opens the cast album in Apple Music.
- **Guitar mode** (iPad on a stand): one line at a time, big, with its chords. Tap the right side of the words (or
  press a Bluetooth page-turner pedal) for the next line, the left side to go back. **Peek** shows the full line.
  The screen stays on.
- **Accent** (OM2G songs only, on the song page and in the comic): the words to change for the 1963 London accent, in
  amber, with how to say each one underneath. **Light London** or **Cockney** (adds dropped H's, "fink", "die" for
  "day"). **Word list** groups them by sound. A section's page and Guitar mode have an Accent switch too.
- Your progress is the same on your phone and iPad, and the 8 AM Today note says what's up next.

## Where things are

- The lyrics are copyrighted, so they're kept in the **private** `off-book-data` repo, never in this public one.
  The app loads them with your access key (Settings, or the Apps screen).
- `index.html`, `styles.css`, `app.js` the app. `accent.js` the accent words (change a spelling there). `sw.js` the offline copy (bump with `tools/bump.sh`).
- `tools/extract.py` + `tools/build.py` read the words and chords out of the score PDFs (no retyping).
  `tools/make-icons.py` draws the icon. `Start Off Book.command` runs it on the Mac (port 8785).
