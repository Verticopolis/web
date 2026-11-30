# Notices for what Pagefind bundles

Pagefind's prebuilt files (the manual's search, `dist/help/pagefind/`) carry
code from other projects that is not installed here: Svelte and bcp-47 in its
UI scripts, mark.js in its highlighter, and Rust crates, Snowball's stemmers
and the Rust standard library in its WASM. The manual's third-party notices
list them from `PAGEFIND_BUNDLE` in `src/build/helpNotices.ts`, with the
license texts kept here, one folder per Pagefind version.

When Pagefind's version changes, the notices step fails until someone checks
what the new version bundles, adds a folder for it with each project's license
text, and updates the table. The table's comment says where the list comes
from. The Rust standard library's notices come from the engine's record
(`src/public/engine/THIRD-PARTY.json`), so it has no file here.
