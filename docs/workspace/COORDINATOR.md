# Coordinator

Open **Coordinator** in the main navigation beside Dashboard, Prompt Queue,
Functions and Info Center. Choose **Coding**, **Research & Knowledge**, or
**Media Librarian** from Harness. Model selection is independent for each harness.
Dashboard, Functions, Info Center and Prompt Queue are also available in its header.

Switching harnesses preserves drafts and submitted work. **All saved tasks** opens
history across all three harnesses. Each task retains its original harness/version;
changing the selector does not change the tools or permissions of a running task.
The existing local inference queue controls GPU access.

## Coding

The [Coding guide](CODING_COORDINATOR.md) covers native project selection, source
edits, Verification Manager, profiles, approvals, checks and review. Existing tasks
remain in their original storage. Old Coding Coordinator routes, shortcuts and
pins continue to open Coordinator. Direct legacy navigation selects Coding.

Task/model/context drafts survive a reload. A fresh desktop launch requires native
project selection again; persisted verification profiles and grants do not grant
arbitrary project access. Coding retains its existing Pause/Resume/Stop behavior.

## Research & Knowledge

Describe a goal, select an installed local text model and choose **Start research**.
The same engine runs from [Chat](../chat/CHAT_GUIDE.md#research-a-question).
For example, ask for evidence comparing two products, a manual for a specific
model, a historical timeline or an explanation of conflicting release notes.
An installed model that supports structured JSON can plan searches, review page
excerpts and search again for missing details. A task can ask one clarification.
Review the question before answering. Avoid secrets and personal information.

- **Research limits** bound each run to 1–5 rounds, 1–6 captured pages and
  1–30 minutes including time spent waiting for replies. Defaults are 3 rounds,
  4 pages and 15 minutes. Each round can send up to two new queries. Attempts
  to read pages are capped at three times the page budget. Existing request
  spacing, site rules and provider limits can further reduce coverage.
- **Send search queries** can run automatically, ask before each query or stay
  off. Each run uses the [Web provider](../development/WEB_SYSTEM.md#providers)
  configured when it starts. Provider preferences are shared. Use Brave or a
  public SearXNG JSON endpoint for general search. Wikipedia is limited to
  encyclopedia entries. Supplied URLs take priority in the first round.
- **Read public pages** can run automatically or require approval for each URL.
  Reviewed pages cannot redirect to a new URL. **Allowed sites** applies exact
  hostnames to evidence and file retrieval, including redirects. Search queries
  still go to the configured provider. To restrict work to supplied URLs, turn
  off searches and link following and use individual page approval.
- **Research activity** records queries, page reads, skips, decisions, failures
  and limits. Choose **Allow once** or **Skip** for a pending request. Both the
  originating Chat and Coordinator can control the same run. **Stop research**
  cancels further work and discards temporary evidence. Requests already made
  cannot be recalled. Interrupted tasks never replay approvals.
- **Review file links** appears when enabled and the run discovers eligible
  public HTTPS links to PDF, ZIP, SWF, JSON or CSV files. Each download needs
  separate confirmation of the exact link. Only download files you trust and
  have permission to use. The app requests up to 20 MiB, blocks redirects,
  checks the file type and hands the file to the download manager without
  opening or extracting it. A retrieval receipt does not confirm a disk save.
  **Stop download** cancels a pending transfer. File checks cannot guarantee
  safety or establish a license.

The app checks citations against captured quotes and asks the model to verify
support. Inspect the sources yourself. These checks cannot guarantee accuracy.

The result shows a cited answer, source links, retrieval/publication dates and
partial coverage. This harness deliberately retains the answer, provenance and
captured source documents in its private saved task, including after app restart.
The separate Web workspace's temporary research lifecycle is unchanged.

**Save S… to Knowledge** explicitly indexes that captured source through the
existing local embedding queue. It saves evidence with provenance, not the model's
generated answer. The receipt distinguishes indexing from an existing duplicate.
Opening the harness or starting research never automatically indexes Knowledge.

## Media Librarian

**Browse registered media**, filter by source/metadata and choose up to 24 items.
Describe an organization goal and select an installed local text model.
**Plan media organization** reads registered names, captions, tags, categories
and recorded hashes. It does not analyze image pixels or video frames.

Review each proposed category, additional tags and reason. Select proposals and
choose **Apply selected metadata**. Existing tags and other metadata are retained;
the proposed category replaces the current category. A changed record rejects a
stale proposal. Actual writes produce receipts; applied proposals cannot replay.
Partial failure preserves receipts for operations that completed.

Duplicate candidates share a recorded hash within the selected items. This is not
a new whole-library scan or a file-deletion tool. Use the existing library tools
for broader duplicate inspection.

For file organization, select items from the saved task, choose Copy or Move and a
configured destination preset, then **Prepare transfer plan**. Configure presets
in Review. Inspect the displayed source/destination entries before confirming the
exact plan. The existing workflow verifies source state, preserves collisions,
consumes the plan once, and retains transfer receipts. Media Manager videos keep
their own transfer workflow. Review exposes history and eligible move undo.

## Persistence and recovery

Research and media runs are stored beneath the local app-data `coordinator`
directory, separate from `coding-coordinator`. They include private task content,
captured evidence, metadata proposals and operation receipts. Up to 100 runs are
retained. **Remove saved task** removes its Coordinator evidence/history; it does
not remove Knowledge documents, transferred files or the review workflow's receipts.
App-data backup/reset owns these directories through its Other app data section.

Research/media planning supports Stop, not pause/resume. After interruption, inspect
the saved state and start a fresh task. Startup never replays uncertain operations.
Stopping retains completed work; it does not undo it. Maintenance is blocked while
a harness or file operation is active. Drafts live in the local browser profile.

## Development

The shared workspace is `src/components/Coordinator.jsx`; bounded research/media
adapters and durable state are in `backend/services/coordinator_harnesses.py` and
`coordinator.py`. Coding keeps its existing native control boundary. The model
cannot switch harnesses, approve its own actions, select arbitrary filesystem
paths, or execute arbitrary endpoints. Tool-catalog entries advertise the UI,
not these mutating controls as general model tools.

Run `tests/backend/test_coordinator.py` with isolated runtime paths, the frontend
Coordinator/navigation/help checks and `node scripts/qa-coordinator.cjs`. Existing
coding, research and media workflow suites exercise their underlying contracts.
See [verification](../development/VERIFICATION.md) for observed tests and limits.
