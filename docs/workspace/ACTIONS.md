# Actions canvas

Open **Workspace → Actions** to keep routines and documents as movable note
cards. Clicking a card title expands its text and children. Cards are reference
notes; they do not execute commands, schedule events or change Windows settings.

## Write and organize

Choose **Add note**, enter a title and text, then **Save note**. **+ Inside** adds
a child. The editor's **Inside** selector changes its parent; **Canvas** returns
it to the top level. Cycles and more than eight nested levels are rejected.
Dragging a top-level grip moves the whole group. With that grip focused, arrows
move 10 pixels and Shift+arrow moves 50. Scroll, choose a zoom level, use **Canvas
origin**, or search for a note to find it again.

Drafts remain mounted when changing workspaces. Saving is explicit. Failed
saves keep the draft and last saved board. If another window changed that note's
text or parent, the stale edit is rejected rather than overwriting it. Layout
changes do not invalidate an open text edit.

Deletion requires button confirmation and moves children up one level. Undo and
redo retain the most recent 20 changes during this renderer session. Saved note
text, nesting, positions and expansion persist across reloads.

## Imports and copies

**Import TXT / DOCX / board** accepts one local file. TXT supports UTF-8 and
BOM-marked UTF-16. DOCX imports text paragraphs, including table-cell text, into a
draft. Formatting, pictures, headers and embedded objects are omitted. Review
the text before saving; the original file is never modified.

The backend import route reads at most 10 MiB. DOCX allows up to 2,000 unique
package members, 40 MiB expanded size and 8 MiB for `word/document.xml`. Only that
XML member is read; no extraction to disk, relationships, external resources,
macros, image decoding or model calls occur. DTD and encrypted/macro packages are
rejected. Output is limited to 100,000 UTF-16 code units per note.

**Export board** saves a versioned JSON copy. Importing it validates the entire
board, shows the number of notes, and adds them with fresh IDs only after
**Add imported notes**. Existing notes remain. Files can contain private text;
choose where to keep or share them.

## Storage and source ownership

The board lives under `local-ai-workstation-actions-v1` in the desktop browser's
local storage, alongside existing workspace state. It is included in desktop
storage backups and removed by a full desktop-storage reset. Keep a separate
export when moving or reinstalling a browser profile. A board supports up to 200
notes and 600,000 total title/text characters. Storage quota failures are surfaced.

A malformed or newer-version saved board blocks writes and remains unchanged.
**Export board** then downloads the raw saved value for recovery; the app does
not silently clear it. External storage changes clear session undo history.

- `src/components/ActionsWorkspace.jsx`: draft, nesting controls and pointer/keyboard interaction.
- `src/actionsBoard.js`: validation, persistence, conflict checks and undo/redo.
- `POST /workspaces/actions/import`: transient upload ownership and decoding.
- `backend/services/actions_import.py`: bounded text-only document reading.

Verification uses synthetic files and isolated profiles. Run the frontend Actions
tests, backend import tests, and `node scripts/qa-actions-board.cjs` for the full
renderer walkthrough. Production browser storage and personal documents are not
used by those checks.
