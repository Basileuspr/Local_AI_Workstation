import {chatHelp} from './help/chat';
import {coordinatorHelp} from './help/coordinator';
import {fileToolHelp} from './help/fileTools';
import {mediaHelp} from './help/media';
import {creativeHelp} from './help/creative';
import {workstationHelp} from './help/workstation';
import {modelHelp} from './help/model';
import {workflowSettingsHelp,imageAdjustmentHelp} from './help/workflowSettings';
import {neuralNetworkHelp} from './help/neuralNetwork';
import {linkedToolHelp} from './help/linkedTools';
import {webHelp} from './help/web';

export const workspaceControls = {
  actions: [['Notes and folders', [
    ['Add note / Save note', 'Create a titled note and save its text on this device. The editor keeps unsaved text when you switch workspaces. Save failures leave the draft open. Up to 200 notes and 600,000 characters fit on one board.'],
    ['Expand / + Inside / Inside', 'Click a card title to expand or collapse it. Add a child note with + Inside, or choose a parent in the editor’s Inside selector. Up to eight nested levels are supported; a note cannot contain itself. Choose Canvas to move a nested note to the top level.'],
    ['Move / Zoom / Find a note', 'Drag the grip on a top-level card. With the grip focused, arrow keys move 10 pixels and Shift+arrow moves 50. Child notes move with their parent. Scroll the canvas, change Zoom, or use Find a note to reveal a card and edit it. Canvas origin returns to the top-left corner.'],
    ['Import TXT / DOCX / board', 'Choose a local TXT or DOCX file of up to 10 MB. Import extracts text without running macros, following links, loading models or changing the source. Review the draft before saving. DOCX formatting, pictures, headers and embedded files are omitted. An exported JSON board is validated and reviewed before its notes are added alongside existing notes.'],
    ['Delete / Undo / Redo', 'Delete asks for button confirmation and keeps child notes by moving them up one level. Undo and Redo restore the last 20 board changes during this app session. Saved text, positions and expansion survive reopening.'],
    ['Export board / storage', 'Export keeps a separate JSON copy with note text, nesting and positions. Notes otherwise live in this desktop browser profile. A damaged or newer saved board is preserved and blocks writes; Export can retain its raw data for recovery. External conflicting edits leave your current draft open.'],
  ]]],
  memory: [['Durable memory library', [
    ['Add memory / Edit', 'Create or correct an explicitly saved fact, preference or constraint. Save memory persists it locally. Unsaved edits remain when switching workspaces; opening another entry or closing its editor asks before discarding changes.'],
    ['Search / Category / Status / Sort', 'Search text, category and project names. Filter active or paused entries, choose a category, and order by priority or last edit. Clear filters restores the full library. Results use pages of 30 memories.'],
    ['Category / Priority', 'Choose a category or type your own to organize entries. Categories do not restrict use to particular chats. Priority 1–5 affects selection; higher priority and recent edits come first. Existing project and chat associations are shown in the editor.'],
    ['Active / Pause / Resume', 'Paused memories remain in the library but are excluded from future requests. Resuming makes them eligible again. Roleplay can separately disable saved memories through Response influences.'],
    ['Next candidate', 'Marks the current shortlist of up to ten active memories for ordinary chat. Project requests can narrow this list and the context budget can shorten content. Check each reply’s Response influences to inspect its supplied context; a candidate badge does not prove use.'],
    ['Delete memory', 'Review the confirmation and click Confirm; no typed word is required. Deletes only that library entry. Existing replies, working summaries and backups can retain copies. Use Pause when you may want the entry again.'],
    ['Refresh', 'Reload current saved entries without discarding editor text. If an entry changed elsewhere, refresh and reopen it before saving; stale edits are rejected.'],
    ['Export filtered memories', 'Save a JSON copy of the entries matching the current filters, including their full text. This is a readable export, not a full app backup or automatic import.'],
  ]]],
  'reference-desk': [['Entries and access', [
    ['Chat access', 'Access starts off. When you turn it on, ordinary desktop Chat models get a short hint about how to ask. They receive no entry text until they ask. Approved matches are shared automatically without a second confirmation.'],
    ['New entry / Edit', 'Keep each entry about one topic. Add alternative names in Tags. A match can include the title, an excerpt of the reference text and the source. Leave out passwords, private keys and sensitive links.'],
    ['Starter references', 'Choose a guide about image formats, selected documents, context limits, source navigation or research. Each opens as an unsaved private draft that you can personalize.'],
    ['Type / Scope', 'Choose context, decision, preference, resource or procedure. Use General or name a project. Each request must match one type and the whole scope name, ignoring capitalization. Either Chat pane can ask about any scope.'],
    ['Approve for model requests', 'New entries start as private drafts. Review the entry before approving and saving it. Clear approval and save, or delete the entry, to prevent future matches. Saved replies and backups can retain earlier information.'],
    ['Search entries / Use in preview', 'Browse drafts and approved entries by text, type, scope or status. Choose Use in preview on an approved entry to fill in a sample request.'],
    ['Preview request', 'Test a lookup locally even with Chat access off. Each significant keyword must occur in the title, text, tags or source of the same approved entry. A request with no matches returns no excerpts.'],
    ['Copy chat prompt', 'Copy a prompt that asks the model to issue a one-line request. Paste it in Chat when access is on. The prompt includes the type, scope and keywords.'],
    ['Request limits', 'A model can request references once per turn without native tools. Echoing a request from the chat does not trigger a lookup. It receives up to three excerpts within 1,200 characters in total. The reply can quote results. The app does not automatically add the excerpts to future prompts.'],
  ]]],
  phone: [['Phone tools and Companion', [
    ['Refresh detection', 'Inspect local Windows installation folders without starting tools, ADB, device connections or notification tests. Core files found checks the main executables and scrcpy server; it does not verify signatures, runtime dependencies or phone connectivity. Results refresh when you return to Phone.'],
    ['Choose folder / Use automatic detection', 'Choose a local KDE Connect installation or extracted scrcpy release folder. KDE Connect can be selected at its root or bin folder; scrcpy supports nested release folders. Choices are saved in the local desktop profile. Automatic detection checks standard KDE Connect locations, extracted scrcpy releases in Downloads and local PATH folders. Store-only or custom packages may require manual selection. An incomplete or missing selected folder remains visible until changed or reset.'],
    ['Screen / Notifications / Messages / Files & photos', 'Read setup guidance for features supplied by scrcpy and KDE Connect. Workstation does not yet start screen sessions, display notifications or messages, transfer files through KDE Connect, or provide call audio or RCS. Official links open in your browser. No installation or device action runs when a section is opened.'],
    ['Companion', 'Open the existing Mobile companion controls for private connection settings, pairing, chat, image batches, Gallery and character profiles. The Dashboard controls remain available. Existing permissions, pairing, jobs and storage are shared, and their security and behavior are unchanged.'],
  ]]],
  'reverse-engineer': [['Tools and launchers', [
    ['What do you want to do?', 'Choose a task to focus on one tool and expand its first steps. Ghidra reads native code, dnSpyEx reads and debugs .NET, JADX opens Android packages, x64dbg steps through Windows programs, and Frida traces live calls with scripts. Each card includes a concrete example and expected result.'],
    ['Search tools / Category / Linked only', 'Filter the five free tools by name, purpose, platform or category. Linked only includes installed defaults and your custom choices. Clear filters restores all five tools.'],
    ['Refresh installed tools', 'Check this desktop’s saved installation receipt and required files. Installed means the registered launcher and required files exist; it does not prove a target was analyzed or every runtime feature works. Nothing launches during detection. Missing files disable the installed launcher until restored or replaced.'],
    ['Official guide / Downloads', 'Open the project guide or download page in your default browser. Your first steps explains what Launch opens, which files to choose, and whether the selected workflow runs the target.'],
    ['Choose program / Change program', 'In the Windows desktop app, select an installed .exe or .lnk using the native file picker. Your launcher choice is saved locally. Choosing a program does not launch it. Custom launcher means a saved selection, not a verified installation or working runtime.'],
    ['Launch', 'Open the selected program or shortcut in its own window. Choose target files, processes and arguments there. The workstation does not embed these applications or run analysis commands. Launch failures are shown here; use Change program if a tool moved.'],
    ['Use installed version / Unlink', 'Remove a custom launcher choice. Use installed version restores the detected default; Unlink appears when no installed default is available. Software, projects and existing Functions buttons remain on disk. Storage failures preserve existing settings.'],
  ]]],
  'testing-lab': [['Testing Lab', [
    ['Set up a comparison', 'Choose a suite revision, local model and optional exact online model/version. Repetitions, context, output limit and timeout are captured in each run. Local requests use the shared Prompt Queue with temperature 0 and seed 42; results can still vary. Each response is an independent request using the case messages. These are text-only model tests, without normal chat memory, Knowledge retrieval or tool execution.'],
    ['Online responses', 'Copy the exact system and message prompt into a fresh online conversation. Turn tools off for a comparable text-only baseline; record provider, exact version, date, web/tool access and reasoning settings in Comparison conditions. Paste each answer once. Online model names and conditions are self-reported; no API calls, credentials, fees or online speed measurements are involved.'],
    ['Automated checks and human review', 'Exact text, contains, does not contain and JSON equals assertions measure only their stated condition. Cases without assertions remain unscored. Human request accuracy, factual accuracy and optional freshness use a 0–4 rubric. Zero is incorrect and four fully correct. Percentages are mean scores; coverage, failure and review counts remain visible. This is a diagnostic suite, not a standardized intelligence ranking.'],
    ['Customize suite', 'Add cases from your use cases or edit the JSON to remove cases, set checks, references and multi-turn messages. Save a new immutable revision; old runs retain the original prompts, reference and rubric. For current-world facts, use live_freshness with a verified reference, source, checked_at and valid_until. Source labels are supplied by you; the lab does not browse or independently verify them. Expired references block new runs and disable affected schedules.'],
    ['Repeat over time', 'Schedule local-only runs every 1–720 hours with a finite run count. The backend must remain open and the computer awake; the tab may be closed. The first run starts on the next scheduler check. One evaluation runs at a time, and missed periods produce one run without a backlog. Disable schedule stops future runs; Stop run cancels only the current run. Completed responses survive interruption, and unfinished requests are never silently replayed.'],
    ['History, evidence and exports', 'Charts compare the same suite content and local settings group among the latest 500 runs. Compare runtime digests and online conditions before drawing conclusions. Response time excludes queueing and model preparation; both are recorded separately. Local tokens/s uses Ollama eval_count / eval_duration and can include thinking tokens. Manual speed is unmeasured. Open a run for its frozen build/settings, raw answers and review. Export its full JSON or a spreadsheet-safe CSV; exported files can contain your private prompts and answers. History lives under the local app-data evaluations folder and follows normal app-data backup/reset behavior.'],
  ]]],
  coordinator: coordinatorHelp,
  'design-programming': [['Design & Programming', [
    ['UI Playground / code viewers', 'Use the tabs inside this main workspace to open the playground, Styling Library, HTML, CSS, JavaScript, or Markdown. Viewer drafts stay mounted when you switch. Browser source actions and existing Functions or pin destinations still open the same viewers here.'],
    ['Starting templates', 'Load one of six combinations of the existing themes and fonts. Templates replace the preview appearance; component choices, sample layout, and preview width remain independent.'],
    ['Color & type / Shape & rhythm', 'Mix every app palette, accent, interface font, code font, and contrast setting with corner, density, surface, button, and motion treatments. Original preserves each existing app control’s treatment. Changes stay in the preview until Apply to app.'],
    ['Live preview', 'Compare generation, dashboard, or chat samples at fluid, tablet, or phone widths. Fixed widths shrink to fit the available pane. Sample buttons and fields never submit model requests.'],
    ['Apply to app / Undo application', 'Apply the palette, fonts, contrast, and supported shared control treatments to this desktop. Shared buttons, fields, navigation spacing, and cards adopt the selected treatments; embedded apps, native surfaces, and preview-only layouts retain their own design. Undo restores the previous app appearance unless it has since changed elsewhere.'],
    ['Save, load & export designs', 'Drafts save on this device. Keep up to 30 named presets, replace one by name, export/import a versioned JSON design, or save the sample preview as HTML. Import and Load only update the draft.'],
    ['Comparison board', 'Add any of the 20 offline library examples, reorder or remove them, and compare them with your current colors and fonts. Each component has an isolated preview. Motion respects the device preference and the Reduced choice.'],
    ['Open preview CSS / HTML', 'Send the generated sample source to its viewer. Edit component CSS sends that component and its HTML. HTML/CSS previews block scripts and network access; JavaScript remains a text viewer.'],
  ]], ['UI Design Mirror (desktop menu)', [
    ['Open mirror / Add current app view', 'Choose Design → UI Design Mirror… or press Ctrl+Alt+D. The separate window restores its saved draft, or captures the current app on first use. Add current app view takes another copy while retaining earlier requests, with up to eight captures.'],
    ['Select and edit', 'Click an element in the copy, or use Find an element and the element list. Change its font, colors, border, spacing or dimensions; edit display text and placeholders where offered. Select parent targets a containing section. UX request records ideas for behavior or layout. All changes belong to that element in that capture.'],
    ['Reset / Undo last edit', 'Use a property’s reset arrow to restore its captured value, Reset this element to clear its requests, or Undo last edit to step back through edits made in this window.'],
    ['Review requested edits / Apply to app', 'After an edit, Review shows original and proposed views with linked scrolling, requested values and an application check. Compare target locates an edit. Apply to app saves only ready changes to the live app on this device, including after restarts. Missing, ambiguous or conflicting targets remain unapplied; open the relevant view, capture again or resolve the requests.'],
    ['Undo last application / Export requests', 'Undo last application restores the design before the most recent Apply, even after restarting. Resetting draft edits or removing captures does not undo an applied design. Export requests (JSON) is an optional record, not a required step. Editing, reviewing and exporting leave the live app unchanged. Written UX notes and native menu styling remain request-only.'],
    ['Workspace in copy / preview limits', 'Choose a workspace already loaded when captured. Double-click copied menus or disclosures, or use Open / close section, to inspect their existing contents. Open a missing view or dialog in the main app, then Add current app view. Embedded apps and browser pages use placeholders; native menu styling is a visual proposal.'],
    ['Saved drafts / Remove capture', 'Captures and requests save automatically on this device, separately from app appearance settings. Copies include on-screen text and available image previews. If saving fails, keep the window open and use Retry saving. Remove capture asks before deleting that capture and its requests; export first to retain a request record.'],
  ]]],
  'info-center': [['Explore features', [
    ['Search features and use cases', 'Search by a task, feature name, example, or control. Multiple words narrow the results together. Escape clears the search text.'],
    ['Category / Clear filters', 'Limit the directory to one navigation category or clear the filters to see every feature again.'],
    ['Use it to / Try this', 'Read practical reasons to use each feature and a concrete example to help you get started.'],
    ['Show controls & detailed guide', 'Expand the same control guide available inside that workspace without leaving the Info Center.'],
    ['Open', 'Switch to the selected workspace. Returning to Info Center keeps your current search and category.'],
  ]]],
  university: [['Learning controls', [
    ['Lessons', 'Choose a lesson and work through its concepts and exercise. Lesson notes and passed checks are saved on this device.'],
    ['Find a lesson / Topic', 'Search titles, concepts and workspace names, or select a topic group. Filtering keeps your current lesson and notes in place. Clear filters restores the whole list.'],
    ['Practice in the app', 'Follow the numbered steps using the linked workspaces, then return to this course. Opening a workspace does not execute the exercise. Check your result gives concrete completion evidence.'],
    ['Copy sample / Save practice file', 'Copies authored practice material or downloads its named TXT, CSV, Markdown, HTML or STL sample. Use these small examples to learn without needing your own source data.'],
    ['Check answer', 'Choose an answer and check it. A correct answer records a passed knowledge check; you can revisit lessons at any time.'],
    ['Copy practice prompt', 'Copies a coaching prompt for you to paste into chat. Copying does not submit a model request.'],
    ['Export notes & progress', 'Downloads the course notes and passed checks as a JSON file. This also keeps a copy when browser storage is unavailable.'],
  ]]],
  'agent-university': [['Agent workflow practice', [
    ['Lessons', 'Study planning, permissions, tool contracts, untrusted content, recovery, and evaluation with written exercises.'],
    ['Find a lesson / Topic', 'Find app workflows by workspace, concept or topic. Foundations stay available alongside planning, supervised actions, media, delivery and the capstone.'],
    ['Practice in the app', 'Open the named workspaces and follow the supervised exercise. Each lesson gives evidence to check; saving a plan or copying a prompt does not run an agent or grant tools to chat.'],
    ['Practice samples / Capstone', 'Use the supplied project brief and data examples to plan, build, verify and package a bounded result. External sends and training are separate explicit actions, not course completion requirements.'],
    ['Your working notes', 'Keep your plan or evaluation design locally. These exercises do not run tools or train an installed model.'],
    ['Check answer', 'Use the knowledge check and explanation to assess your understanding; correct answers record progress.'],
    ['Copy practice prompt / Export notes & progress', 'Copy a lesson prompt for manual use in chat or download a JSON copy of this course’s notes and progress.'],
  ]]],
  'neural-network': neuralNetworkHelp,
  'break-room': [['Mini Piano', [
    ['Piano keys', 'Hold a key with your mouse or touch to play; hold several for a chord. Focus a piano key and use Space or Enter, or click the piano and use the letter shortcuts shown on its keys. Shortcuts work while focus stays inside the piano.'],
    ['Audio → notes', 'Select a local audio file, choose a 1–30 second excerpt, tempo, timing grid and detection threshold, then Convert audio to notes. The local Basic Pitch model estimates pitches and chords. Review as piano template opens an editable draft; Save template adds it to the live practice guide. Download MIDI preserves detected timing. Update timing re-snaps existing notes at the chosen BPM and grid. Cancel or leaving Break Room ends conversion.'],
    ['Spotify track reference', 'Attach an official Spotify track link or URI to a template. Listen on Spotify opens the track; Open in Linked Applications selects its Spotify tab and fills the track link. Open Spotify player and press Play there to listen. Return to piano comes back to Break Room. Spotify streams are not downloaded, synchronized with the guide, or analyzed.'],
    ['Sound & effects', 'Choose Clean, Warm, Dreamy or Retro, or adjust waveform, brightness, reverb, echo, tremolo and sustain. Reset effects returns to Clean.'],
    ['Lower / Higher octave', 'Shift the visible keyboard from C1 upward. Choose 2, 3, or 4 octaves, or the full A0–C8 88-key range. Changing the range releases held notes.'],
    ['Volume', 'Adjust the piano’s volume. Playback also follows Sound output and the Sound Mixer Audio channel. Notes stop when you leave Break Room, move focus outside the piano, or leave the app.'],
    ['Lesson / template · Listen / Practice / Stop', 'Choose one of 29 ready-made lessons or your saved templates. Listen plays the sequence at its BPM and highlights keys. Repeat loops the demonstration. Practice highlights the next note or chord and advances when you play exactly those keys; release between steps. For a rest, count its beats then choose Next step. Stop ends the activity.'],
    ['Live note guide / Play along', 'Falling bars line up with the actual piano keys and show computer-key shortcuts. The prompt names the current chord and the next three steps appear underneath. Practice waits at the line until you play the right keys. Play along gives a four-beat count-in, moves notes at the selected BPM, and scores note/chord attacks as hits or misses. Release and press again for repeated notes. Rest steps are not scored. Leaving the piano or app stops the run. Hide Live note guide when you want to play freely.'],
    ['New template / Use as template / Edit template', 'Create a sequence or adapt an existing lesson. Name it, add instructions and a default tempo, then enter notes such as C4 Db4, chords such as [C4 E4 G4], and rests such as R. A suffix such as :2 sets the beat length. Or play a note/chord, release it, then Add played keys. Save template remembers it locally. Download template keeps a JSON copy; Delete template offers Undo delete.'],
    ['Note names / Enharmonic equivalents', 'Show sharp names, flat names, or both on black keys. The selected-key line, tooltips and expandable reference include white-key equivalents and optional double accidentals. Spellings use the written octave, so B♯3 = C4 and C♭5 = B4. Templates accept #, b, ##, bb, x and the corresponding musical symbols.'],
  ]], ['Help identify faces', [
    ['Photos from', 'Choose all analyzed images, Image Library, or Image Manager. First use Group faces and classify in REVIEW / Image Manager. Questions reuse saved crops without scanning or loading a model.'],
    ['Name / Yes', 'Confirm the proposed name, choose an existing person, or enter a new name. Yes updates this face in the existing REVIEW people groups; a new name labels only this face.'],
    ['No / Skip', 'No records a rejected match and separates this face from a mistaken group when needed. Skip saves no answer and leaves the face available on a later visit.'],
    ['Single face / Compare / Show photo context', 'Small crops, low detail, and uncertain matches open beside an existing reference when available. Switch the view or show the original photo to check its setting. Similarity suggests a match; your answer confirms it.'],
    ['Undo / Not a face', 'Undo restores the last saved answer unless another REVIEW correction changed it. Not a face removes the crop from people grouping and can also be undone. Source images are preserved.'],
    ['Availability', 'Hidden, locked, changed, missing, and unavailable images are left out of questions and references. Names and answers remain local in the REVIEW catalog and survive restarting the app.'],
  ]], ['Memory Match', [
    ['Cards', 'Reveal two cards per move. Matching pairs stay visible; other cards turn face down after a short delay.'],
    ['Pause game', 'Hide the cards and pause pair resolution. Resume returns to the same game; hidden workspaces also pause resolution.'],
    ['New game / Play again', 'Shuffle a new board and reset its move count. Your lowest completed move count remains saved on this device.'],
  ]]],
  ...fileToolHelp,
  ...mediaHelp,
  ...creativeHelp,
  ...workstationHelp,
  ...linkedToolHelp,
  ...webHelp,
  workflows: [...creativeHelp.workflows,...workflowSettingsHelp],
  'image-editor': [...creativeHelp['image-editor'],imageAdjustmentHelp],
  chats: chatHelp,
  '3d-viewer': modelHelp,
};
