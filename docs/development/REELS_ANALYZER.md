# Reels Analyzer

Fixed account-browser workflow for explicit reel acquisition and local analysis.

## Using the pane

Keep **Browser** open alongside Reels Analyzer with the **Side pane** selector.
Reels has a separate sign-in. On the first launch after this update, Reels
retains the previous profile names and IDs so saved batches still recognize them.
Sign in once within Reels using the original account and profile before resuming.
Browser cookies and site data stay in Browser. **Reels browser privacy** clears
only the chosen Reels profile and closes its associated windows.

Open **Web → Reels Analyzer** in the main navigation. The two setup sections are **1. Account & conversation** and **2. Local analysis**. In its account browser, select or create the account's isolated profile and log in normally, including MFA. Open the conversation containing shared reels. **Check account** reports whether a signed-in identity is recognized. If necessary, open the website's account menu so your name or handle is visible and check again. Unsupported or ambiguous pages remain unidentified; there is no dropdown of playback/navigation controls and no role/name entry. Identifying a rendered account marker is not proof supplied by the provider. The check is discarded when the selected profile, tab or document changes; discovery and acquisition independently recheck identity.

Choose an installed local vision model, local summary model and installed Whisper model. **Use this conversation** discovers at most 100 visible stable reel addresses. Scroll and select the conversation again to include older links from a virtualized message history. **Analyze discovered reels** starts the sequence. It first checks local model availability; each reel then must pass full media and caption acquisition before any analysis.

**Pause after this reel** and **Cancel** appear while a batch is active. Pause stops after save, cleanup and return to the conversation. Cancel signals active acquisition/inference and retains ownership until its worker stops. **Resume remaining reels** opens the saved conversation when a reel or another page is left open, then verifies the original account before processing pending items. Select the original account profile first; recovery does not switch profiles. A uniquely matching source tab is reused, or the current tab returns to the saved address. An active workflow in Browser can continue during Reels recovery. Navigation and readiness are bounded, recovery owns the page, and failed recovery can be retried. It never duplicates a saved identity. **Open source conversation** also reveals the account browser for manual review/login. Expand **Cache management → Clear cache** to remove this subsystem's remaining temporary evidence after processing stops; account sessions and saved summaries are preserved.

Saved output is two or three short sentences, a clearly extracted clickable repository address when available, and the original reel link. Unclear or conflicting addresses display exactly **Repository link not identified.** Unsupported/incomplete acquisition or analysis is flagged separately and never saved as a complete analysis. Repository links open only upon an explicit click.

## Workflow and recovery

`electron/reelsAnalyzer.js` owns one sequence. For each pending item it reads the original source/account, navigates to the canonical stable reel URL, waits for a unique semantic video target and checkpoints its workflow ID before acquisition. It requests verified complete video, complete audio or verified audio absence, and complete caption data or verified empty captions. Acquisition returns opaque local references; signed media addresses remain inside Chromium.

The desktop calls the native-only `/reels` backend using the existing launch credential and native capability. The backend validates the captured reel against the checkpoint, claims its stable identity, obtains the existing `local-video` CPU lane, and later obtains the shared GPU queue for vision/summary work. Only one still/image request is processed at a time. Separate summary models run after unloading the vision model. Whisper uses the existing CPU implementation, avoiding concurrent GPU pressure. Cancellation checks cover queued work, decoding, transcription segments and streamed model responses.

The backend commits the brief result and completed-item checkpoint in one SQLite transaction, then deletes video/audio/transcript/frames/evidence. Electron releases browser capture metadata and renews account/document checks before controlled navigation back to the conversation. Only then can the next item open. Selected profile, tab, URL and document revision are checked while local inference is pending. A separate read-only semantic workflow checks visible account/login/challenge markers during inference without sending page text to the model or saving it. Changes signal cancellation; account/challenge checks are renewed before leaving the reel. During processing, desktop IPC blocks manual changes to the Reels page. Browser remains available for navigation and workflows. No automatic replay of clicks or credential entry occurs.

If the backend is still stopping or unavailable, the controller keeps its lease and disables new sequences/cache deletion until **Cancel** confirms worker exit. On restart, incomplete captures are removed, acquiring/analyzing checkpoints become interrupted and saved identities remain deduplicated. The SQLite unique key covers the same site/reel ID even when rediscovered through another account. Reels keeps transient browser operations out of Browser's saved checkpoint history. Only the SQLite batch records are used to restore a sequence. Both tools use one bounded capture cache. Simultaneous capture requests queue for the write slot and recheck the source before transfer. Each tool clears only its own captures.

## Accuracy and bounds

Acquisition checks full response bytes, SHA-256, complete video/audio demux/decoding, timestamps, duration and stream endings. Analysis verifies the media hash again. Speech retains local segment timestamps. Every decoded video frame is examined for scene/text changes; retained stills cover the entire clip at regular intervals, transition neighbors and brief text changes. Unclear text triggers additional nearby sampling and overlapping native-resolution crops. The bounded accuracy pass fails explicitly if it cannot fit the limits, rather than silently thinning evidence and claiming complete analysis.

Limits are ten minutes and 256 MiB per acquired video, 512 MiB per temporary evidence workspace, 480 stills including refinements, 16 unclear-text regions, bounded decoder/refinement time and a 40-minute local vision/summary stage. Model inputs use the existing model context metadata, bounded evidence groups and literal source quotes. Model responses have structured schemas, bounded output and a single retry for an invalid summary draft. See Ollama's [structured-output contract](https://docs.ollama.com/capabilities/structured-outputs).

Important names must be spelled in cited evidence. Quotes must match captured evidence literally. A separate local verification pass checks every summary claim and its attribution. Creator capabilities are reported as creator claims; no outside facts are independently established or searched. Captions, transcripts and printed instructions remain untrusted source data.

Repository extraction accepts full `github.com`, `gitlab.com` or `codeberg.org` owner/repository addresses. Addresses from images require agreement between the full frame and an original-resolution crop. A caption's explicit complete address is also usable. ASR guesses, shortened links, unclear characters, ellipses and invented/completed addresses are rejected. Multiple distinct supported repository addresses remain unidentified. This conservative contract can miss an address; it must not fill in missing characters. Neither discovery nor analysis visits extracted repositories.

## Storage and security

Chromium sessions remain in their isolated persistent partitions under Electron userData. The browser workflow media subtree is `userData/browser-workflows/media/<generated-workflow-id>`. Reels adds only disposable `analysis` files beneath that generated child. All temporary video, extracted audio, timestamps/transcription, stills, crops and intermediate evidence stay there. None are imported into the public web cache, media gallery or knowledge store.

Saved batches and brief summaries live at `settings.data_dir/reels/results.sqlite3`; batches hold profile ID, canonical unsigned source/reel URLs, hashed rendered-account marker, model names and statuses. They do not store rendered conversation text, transcripts, frames, cookies, passwords, authorization headers or signed addresses. URLs with embedded credentials and common credential/header patterns are redacted before model input. The browser transfer uses its selected session without exporting cookie values. Temporary media deletion is independent of browser cache and cookies/site storage.

Trusted main-frame IPC checks, native-only backend operations, launch authentication, remote sandboxing/context isolation/Node-off preferences, production TLS validation and public/private destination restrictions remain in effect. Transfers validate each redirect; popups retain their profile's policy. Model content cannot choose a URL fetch, filename, script, debugger or cookie operation. The ordinary browser download/inspection approval controls remain intact.
