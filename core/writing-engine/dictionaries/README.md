# Custom dictionaries

Editor → Dictionaries opens a personal dictionary (all books for the current local account) or a book-specific dictionary. Both are consulted during a local spelling review of the open chapter. Add, remove, search, import and export one-word-per-line text lists. Each list is capped at 5,000 unique words. Custom spellings are case-insensitive; display spelling is retained.

The dictionaries are stored in browser localStorage, namespaced by account and book. They do not sync across devices. Export to back them up before clearing browser data. No manuscript text or custom words are sent to a service. The worker downloads only bundled static English spelling resources, on demand, and is terminated when the dialog closes. It does not modify the editable DOM, undo history or saved manuscript.

The browser's native spellchecker is separate: websites cannot add to its dictionary. Its underlines remain enabled by default and can be switched off for the current editor session. The Alysum review is on demand and uses American English; results are possible misspellings, not automatic edits. Import/export is plain text, not Hunspell affix syntax.

## Third-party resources

Vendored from https://github.com/cfinke/Typo.js :
- `typo/typo.js`, upstream blob ed0dc2b73da70cc1e11a812c53efc57556fd4985; unchanged implementation with an appended ES module export. See vendor/TYPO-LICENSE.txt (BSD-3-Clause).
- `typo/dictionaries/en_US/en_US.aff`, blob d0cccb3dc7fbffc25be0e0677b16270e79fe7796; `en_US.dic`, blob b41fd203e6daf76934db99dec6572a230516368a. See vendor/SCOWL-LICENSE.md for original notices and credits.

Run the custom dictionary tests with the project's Node test environment. Verify the real browser dialog on mobile and desktop, including worker loading, add/remove, scope isolation, and manuscript saving after closing the dialog.
