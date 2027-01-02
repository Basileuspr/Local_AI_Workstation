# Workspace guide

Use navigation to open a tool, the side pane to keep a second workspace visible,
and each tool’s **Info** control for its local instructions. Detailed workflows
have one owner in the [documentation index](../README.md).

## Find a tool

Type in **Find a tab** to search all groups. Press Enter to open the first
result or use the arrow keys to choose one. Within the results, Home and End
jump to the first and last options. Escape clears the search.

Use **Arrange** to move frequently used tabs higher. On narrow sidebars, look
for the list with up and down arrows next to the expand button. In short tab
panes, scroll above the groups to reach Dashboard and the other utilities.
Double-click the divider below the groups to restore the default height.

## Application lifecycle

Close (X), Alt+F4 and File → Exit quit the desktop and stop its owned backend.
Minimizing keeps work running. Finish or cancel active work before quitting;
backend-owned generation jobs do not survive a backend restart.

Rebuild/restart after changing Electron, preload or backend code. Redraw Window
refreshes painting without reloading the renderer; a full refresh can lose
unsaved pane state. Startup can open blank or resume the last chat when configured.

## Chat, appearance and side panes

Workspace options control layout, side panes and the second chat. Resize panels
within their supported bounds; narrow layouts adapt controls and transcript width.
Appearance controls change the displayed interface, not model capabilities.

In a split view, previews, editors and tool dialogs stay in the pane where you
opened them. For example, pin **Image Gallery** beside Chat, open an image and
type or send a message while the image stays open. Click inside the viewer to
browse with the arrow keys or press Escape to close it. You can also open the
Gallery first and choose **Chat** as its side pane.

When both panes have sidebar controls, use the buttons below the navigation
list to switch between **Chats**, **Image library** or **Prompt buttons**.
For example, with Chat pinned beside Gallery, choose **Chats** to reopen a
conversation or **+ New Chat** to start one while keeping the image visible.

A link to a visible tool opens the requested item there. A link to a third
tool opens it in the pane you clicked. For example, **Edit Image** in a pinned
Gallery opens the editor beside Chat. This leaves your saved pairings intact.
Use the navigation sidebar to choose a main workspace. Application
settings, updates, data resets and system file pickers can still cover the window.

Use [Chat](../chat/CHAT_GUIDE.md) for exact response limits, thinking, attachments
and generated documents; [Characters](../images/CHARACTERS.md) for roleplay;
and [Knowledge](KNOWLEDGE_VAULT.md) for indexed context. Index notes and checklists
remain separate from chat history and Knowledge ingestion.

## Phone

Open **Workspace → Phone** for KDE Connect and scrcpy installation detection.
**Refresh detection** checks standard Windows KDE Connect folders, extracted
scrcpy releases in Downloads (including nested release folders), and local PATH
entries. **Choose folder** saves a location in this desktop's profile; **Use
automatic detection** removes that override. An incomplete or moved selection
stays visible until you change it. Store-only and custom installations may need
manual folder selection. Complete portable scrcpy releases should stay together.

**Core files found** means the main executable files and, for scrcpy, ADB and
the server are present. It does not verify versions, signatures, runtime
dependencies or a working phone connection. Detection never starts KDE Connect,
ADB or scrcpy. Screen, Notifications, Messages, and Files & photos contain setup
guides; their Workstation device controls are reserved for later phases. Open
the installed tools separately to use those capabilities. Full call audio and
RCS are outside this integration.

**Companion** reuses the existing Mobile companion setup and pairing controls.
They also remain on Dashboard. Existing chat, image jobs, Gallery, permissions,
pairing and storage are unchanged. Browser clients can use Companion and setup
guides; installation detection requires the Windows desktop. See the
[Companion README](../../mobile-companion/README.md) for its existing features.

## Web

Expand **Web** for **Browser**, **Research & Sources**, and **Reels Analyzer**.
Any two can run side by side with separate tabs, sign-ins and volume controls.
Bookmarks are shared. In Live research, **Browser fallback** opens an independent
page. Choose **Use research browser page** to read it, or **Use current Browser
page** to read the selected main Browser tab.
Research & Sources groups model-free search/preview, local-model research,
recurring public sources, and the public page importer. Chat's Internet button
remains a shortcut to that importer. Each Web tool's Info bubble explains its
controls, storage and account boundaries; Info Center has the same Web category.
Existing tool routes and side-pane selections remain available. Arrange remembers
Web's position and its tool order; Find a tab searches all three destinations.

## Reverse Engineer

**Reverse Engineer** is a main-bar tab beside Dashboard and the other utilities.
It includes five free tools with distinct primary uses: **Ghidra** for reading
native code, **dnSpyEx** for reading/debugging .NET, **JADX** for Android packages,
**x64dbg** for stepping through Windows programs, and **Frida** for scripted live
tracing. Overlapping alternatives were removed from the catalog. Choose a task
under **What do you want to do?**, search, filter by category, or show linked tools.
The tab is also available through Find a tab, Functions, side panes, captures,
and Info Center. Existing saved tab arrangements gain it without losing their order.

Each card explains the file types, a concrete example, what Launch opens, three
first steps and the expected result. Ghidra, dnSpyEx and JADX can read files without
running them; debugging and tracing execute or attach to your selected target.
Programs open in their own windows. Official guides open in the default browser.

The local installation setup links tools automatically. **Refresh installed tools**
checks the profile's installation receipt, registered shortcut and required files;
**Installed** does not prove every runtime feature or target analysis works.
Missing files disable the default launcher. **Launcher settings → Change program…**
can override it with an installed `.exe` or `.lnk`. **Use installed version** removes
the override. If there is no installed default, **Unlink** removes the custom choice.
Select analysis targets inside the external tool. Frida opens a prepared terminal
without attaching to anything; mobile tracing requires separate device setup.

The private desktop profile stores `reverse-engineer-installations.json` (schema
version 1, per-tool registered UUID, version and required absolute file paths)
beside `program-launchers.json`. The renderer receives only names, versions, IDs
and availability. Custom choices use a local renderer map and take precedence.
Old choices for retired tools are ignored without invalidating retained choices;
their installed software and existing Functions buttons are unaffected. Runtime
files and receipts stay outside the repository. Browser-only views keep guides
available but disable native selection/launch.

## Design & Programming

### UI Design Mirror (menu bar)

Open **Design → UI Design Mirror…** in the desktop menu bar, or press
**Ctrl+Alt+D**. This opens a separate offline child window with a visual copy of
the rendered application. It has no app API connection or working app actions.
Neither editing, **Review requested edits**, nor exporting applies changes.

Click an element in the copy, or use **Find an element** and the element list.
Change that element's font family, size, weight, style, colors, border, corners,
padding, spacing, alignment, or dimensions. Leaf labels and field placeholders
can be rewritten. **Select parent** targets a containing section; the UX request
field records behavior/layout ideas that styling controls cannot demonstrate.
Restore a property with its reset arrow, reset the selected element, or undo the
last edit. Requests are specific to an element in a capture, not global rules.

The bright **Review requested edits** button activates on the first change. It
opens original/proposed views at identical viewport sizes with linked scrolling,
plus a per-element table of original and requested values. **Compare target**
opens the relevant capture and workspace. **Continue editing** returns to the
playground. The application check identifies ready changes and shows the target's
current value in the live app. **Apply to app** applies only those ready changes
and saves them on this device across restarts. **Undo last application** restores
the design before the most recent Apply, even after a restart. Original captures
remain frozen for comparison. Resetting draft edits or removing a capture does
not undo an application.

Targets must still match their captured identity uniquely. Missing or changed
targets, duplicate controls without a distinct identity, conflicting requests,
native menu proposals and written UX notes remain unapplied and are marked in
the review. Open a missing view in the app and capture it again; resolve conflicting
requests before applying. A target that changes after review cancels the batch,
so refresh the application check before retrying. Applied overrides follow their
identified elements when views remount without changing field values or actions.

**Export requests (JSON)** is an optional versioned request record containing
targets and before/requested values. It does not apply anything or include the
full captured copy.

**Workspace in copy** previews workspaces whose DOM was mounted at capture time.
Double-click a copied menu/disclosure, or use **Open / close section**, to inspect
its existing contents. To include newly loaded content or a conditionally created
menu/dialog, open it in the main app and choose **Add current app view**. Up to
eight captures share one draft, bounded to 48 MiB. Lazy views not yet mounted are
marked unavailable. Media already decoded in memory can be copied; no assets are
fetched. Embedded apps, browser pages and native surfaces use placeholders, and
shadow-root internals are excluded. The native menu bar preview is a design
proposal; the operating system still draws the real menu.

The mirror automatically saves its captures and requests separately under the
desktop profile's `ui-design-mirror/draft.json`, and restores them on reopening.
Captures include on-screen text; password, hidden and file input values are blanked.
Export includes requested values and target descriptions, without the full copy.
**Remove capture** asks before removing its requests. Save failures remain visible
with a retry action, and ordinary window closing waits for outstanding edits to
save. Mirror drafts do not change the application appearance preferences.
Applied overrides and one prior design for Undo are stored separately in
`ui-design-mirror/applied.json`. These are local display overrides; they do not
rewrite application source or synchronize to the other computer. If saving an
application fails, the previous design is restored. An unreadable applied-design
file is preserved and reported rather than replaced with defaults.

### Shared appearance playground

**Design & Programming** is a main tab beside Dashboard, Functions, and Info
Center. It contains **UI Playground**, **Styling Library**, **HTML Viewer**,
**CSS / Styling**, **JavaScript Viewer**, and **Markdown Viewer**. Find a tab,
Browser source inspection, Functions, and existing pins still reach the individual
viewers. Arrange tabs also controls their order inside this workspace.

Start with one of six templates, then independently choose any existing palette,
interface font, code font, and contrast setting. Mix accents, corner treatments,
information density, card surfaces, button styles, and reduced motion. Compare
generation-studio, dashboard, or chat samples at fluid, tablet, and phone widths;
fixed preview widths shrink to fit the pane. Sample controls make no model calls.

The comparison board accepts all 20 Styling Library examples. Add or remove
components, reorder them, and compare them with the current palette and type.
Each preview is isolated. **Add to playground** in the library transfers an
example to this board. **Open preview CSS / HTML** and **Edit component CSS**
send the corresponding generated source to the existing viewers.

Changes stay in the preview until **Apply to app**. Applying saves the palette,
fonts, contrast, and supported shared-control treatments for this desktop.
Corners affect shared buttons and fields; density adjusts shared tool/navigation
spacing; surface/button choices affect common cards and tool actions. Embedded
apps and native surfaces retain their own styling. Sample layouts and components
remain in the playground. **Undo application** restores the preceding appearance
unless another appearance change has happened since; **Use app appearance**
copies current settings into the draft. **Original** keeps each control's existing
treatment. Appearance settings still provide a full appearance reset.

The draft and up to 30 named presets save locally. Saving an existing name replaces
that preset. Export/import a versioned design JSON to move it between computers;
imports and preset loads only change the draft. **Save preview HTML** exports the
selected sample, while design JSON includes the comparison-board selection.
These local designs are removed when their browser storage is cleared.

## Viewers, canvas and Paint

Markdown in Design & Programming offers source and formatted views. HTML/CSS preview runs in an opaque
sandbox with scripts, forms and external resources disabled.

Spreadsheets opens UTF-8 CSV/TSV with search, sorting and row/column selection.
Files have no application byte, row or column ceiling. Formulas remain text;
XLSX is not supported. Sending data to chat uses a bounded excerpt with scope and
truncation notes. Viewer drafts survive tab navigation, not a reload.

Canvas provides text, shapes, lines, arrows and freehand drawing on a persistent
board, with current-session Undo/Redo. Paint is a separate local drawing workspace.
Save/export intended output explicitly; these are not image-generation models.
Use [3D Viewer & Editor](../media/THREE_D_VIEWER.md) for STL/3MF/project editing.

## Shortcut Registry

Open Viewers → Shortcut Registry or pin it beside chat. Application folders start
collapsed. Search by action/keys and filter by application/category/type; matching
folders expand. Save/Copy Reference includes all matching entries, even in
collapsed folders.

Create personal entries or an application folder. Built-in entries are read-only.
Personal entries and names live in browser storage and are removed if it is cleared.
Custom icons are local image files up to 128 KB; icons are not exported in text.
The bundled Word/Excel references describe those applications, not a claim that
Document Editor implements every listed shortcut.

## Utilities and storage

[Functions](FUNCTIONS.md) owns explicit program launch, capture and fixed sequences.
[Local Files and Folder Review](FILE_TOOLS.md) owns bounded local file inspection.
Hash Auditor compares content hashes and reports differences; an equal hash
establishes byte identity, not that a file is safe or semantically correct.

[Storage libraries and backup](STORAGE_AND_BACKUP.md) explains managed media,
external folders, restore and reset. Image Manager and Media Manager have separate
catalogs/data owners. Review the owning tool before deleting a file or record.

[Audio](../media/AUDIO.md) includes Sound Mixer and playback recording.
[Web Research & Sources](../development/WEB_SYSTEM.md),
[Browser](../development/BROWSER.md),
[PC bridge](../setup/PC_BRIDGE.md) and
[Mobile companion](../../mobile-companion/docs/SETUP.md) each have separate connection
and persistence boundaries.

## CHIMERA in Break Room

Expand **CHIMERA voice synthesizer** in the desktop app. In **Play**, press
**Breathe** and drag the tongue or lips to hear the vowel change. Select
**Speak** to read text aloud, **Sing** to set words to notes, **Bestiary**
for animal calls or **Beatbox** for percussion. Use **Full screen** for
more space and Escape to return.

Collapsing CHIMERA or leaving Break Room pauses the sound and keeps the
instrument open with your edits. Select **Resume sound** to continue.
CHIMERA uses the system default audio device. It follows Workstation's
master and Audio channel levels, including mute and solo. Mixer effects
and recording do not apply. Use the standalone app for external MIDI.

Workstation reads the existing CHIMERA web build in
`Documents/Chimera/app/dist` on demand. Keep that folder in place.
No separate server or browser is needed. The embedded instrument has
its own local storage, separate from the standalone browser session.

## Break Room: Atari 2600 arcade

Expand **Atari 2600 arcade**, choose a local `.a26`, `.bin` or `.rom` cartridge,
then press **Play**. No games are bundled or downloaded. Cartridge format is
detected automatically; close the cartridge to choose a format explicitly if
detection fails. Common formats are supported, not every cartridge or peripheral.

Click the screen for keyboard control: player one uses arrows/Space; player two
uses W A S D/F. F1 selects, F2 resets and Escape pauses. Two gamepads can use the
D-pad/left stick and face buttons, with Back/Start for Select/Reset. On-screen
buttons control player one. Optional paddles use the first two players' left/right
controls. Physical controller compatibility still depends on the operating system.

Three save slots are kept per cartridge content hash. Saving or loading pauses
the game. Reopen the same cartridge after restarting the app to load a slot;
clearing app browser storage removes these saves. ROM files are never changed or
stored in the slots. **Power cycle** restarts the console without deleting slots.

Changing workspaces, hiding or collapsing the arcade, moving focus outside it or
leaving the window pauses play. Resuming is always explicit. Sound starts disabled;
enable it under console settings and press Play. It uses the app's Audio mixer
channel and selected output. Emulation runs in a worker only while playing;
paused games retain state without continuously ticking. See the dated
[verification](../development/VERIFICATION.md#november-28-atari-2600-arcade) for the
limited AI-generation performance measurement and untested hardware cases.

## Review and publication

Use [development](../development/DEVELOPMENT.md) for source synchronization,
validation and the Dashboard GitHub update workflow. A build identifier records
source metadata; it does not certify every feature or installed runtime.
See [verification](../development/VERIFICATION.md) for dated results and known gaps.
