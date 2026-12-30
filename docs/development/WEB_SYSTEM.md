# Web Research & Sources

This workspace separates search/preview, temporary model-assisted research and
explicit recurring public sources. The Browser and public URL importer have
different lifetimes and authentication boundaries.

Open **Web** in the main navigation. It groups **Browser**, **Research & Sources**
and **Reels Analyzer**. Research & Sources has four modes: **Search & preview**,
**Live research**, **Recurring sources** and **Import page**. Arrow keys cycle
these mode tabs; Home/End select the first/last. Switching modes retains drafts
and submitted work. Refreshing the app clears unsaved drafts.

## Search and preview

1. Open **Web → Research & Sources → Search & preview**.
2. Choose a provider, enter a query and search. Cards show provider snippets,
   not evidence that the destination page was read.
3. Select **Preview this page**, or enter a direct Page URL.
4. Optionally include one page image. Review the final URL, retrieval time and
   available publication metadata.
5. Use **Save source in new chat** to save attribution and a bounded excerpt.

No local model is needed for search or direct preview. Image failure retains
captured text. Saving a chat does not index Knowledge, create a recurring source
or automatically send image pixels/OCR to the chat model.

Jobs are memory-only, with one active lookup, at most 20 retained jobs and expiry
30 minutes after completion. Clear results discards temporary results; saved chats
and image blobs remain governed by normal explicit storage cleanup.

## Providers

Chat research, Coordinator, Search & preview and Live research share the saved
search provider. Wikipedia covers encyclopedia articles. For general web search,
choose **Local SearXNG (general web, no key)**, a public HTTPS SearXNG JSON
endpoint, or Brave with your API key. Provider failure does not silently switch
providers. Direct preview needs no key.

### Local SearXNG

Enable JSON in the SearXNG instance's `search.formats`. The local provider posts
only the query, format and safe-search level to `http://127.0.0.1:8888/search`.
It ignores environment proxies, rejects redirects and limits responses to 1 MiB.
SearXNG forwards queries to its configured external engines. The app counts each
query against the shared request budget. A single query may contact several
engines. Their availability and rate limits vary. Result links, page reads and
downloads still pass through the normal public destination checks.

An independently managed instance can listen on that loopback address. For the
optional managed Windows installation, the trusted backend environment contains
`venv/searxng-home.txt` with the absolute local installation directory. That
directory holds a separate `venv/Scripts/python.exe`, `serve_local.py` and private
settings. Only register a trusted installation. The backend starts the helper
with `--workstation` on the first authorized query, waits for its `ready` line
after binding, and closes its stdin on shutdown. The helper exits on EOF.
Recreating the backend virtual environment requires restoring the marker.
Keep the environment, service files and instance secret outside version control.

If a query fails, check whether another process occupies port 8888, whether JSON
is enabled and whether the engines responded. Use **Search & preview** to test
the provider independently of a model. The separate remote SearXNG option
requires a public HTTPS search URL, usually ending in `/search`.

### Brave

The provider receives the submitted query. A Brave key entered in settings stays
in backend memory; the API reports only presence/source. Remove session key can
fall back to a configured environment key. For persistence set
`LAW_BRAVE_SEARCH_API_KEY` in the local launch environment. Never put credentials
in source URLs or committed settings. Only the fixed Brave API endpoint receives
its key, without redirect forwarding.

## Live research

An installed local model proposes queries, reads a bounded selection of checked
pages and synthesizes an answer with source IDs/quotes. Context is limited by the
selected model and the research cap. Unknown citations, uncaptured quotes and
unsupported numeric/date/version tokens reject a draft.

These checks establish support in captured evidence, not that a publisher is
correct or that the whole web was searched. Explicit seed URLs can provide partial
coverage when search fails. Questions, bodies and answers are temporary; discard,
expiry and backend shutdown remove them. No automatic chat/Knowledge write occurs.

For a JavaScript-only page, open **Browser fallback** in Live research and
choose **Use research browser page**. This browser has separate tabs, sign-ins,
privacy controls and a volume channel. Opening a failed source here leaves the
main Browser and Reels pages alone. To capture an existing main Browser tab
instead, choose **Use current Browser page**. Bounded redacted prose is bound to the current
profile/document/URL. Login challenges or changed pages stop capture. Browser
secrets and forms are excluded. Reels Analyzer has a separate account page
that this action cannot read.

## Recurring sources

Create a named source with seed, allowed hosts, path rules, interval, discovery
limits and retention policy. Public links, feeds and sitemaps populate a bounded
frontier. Configuration changes cancel the current run.

Operational SQLite stores URLs, hashes, timestamps, validators, jobs/checkpoints
and notifications without page bodies. Monitor-only retains metadata. Keep latest
content uses a separate bounded store. Notify-on-changes creates in-app
notifications; it does not send external messages.

**Save to Knowledge** is a separate explicit handoff using the existing embedding
queue and source/version identity. Automatic changed-page indexing and unlimited
version archives are not implemented. Clearing retained content preserves crawl
state and Knowledge; later retrieval obtains a new body.

Independent monitoring requires the explicitly installed/enabled background worker.
It is not created by simply opening the workspace. On Windows, use its provided
background controls and inspect status before closing the desktop. Disable and
wait for the worker before app reset/import. For an explicitly managed non-Windows
service, the entry point is `python backend/web_worker.py --data-root <app-data-root>`;
host setup must enable it and supervise the process.

## Public retrieval and importer

Open **Web → Research & Sources → Import page** for the same public page importer
available through Chat's **Internet** shortcut. Enter a public URL, optionally
save up to 24 images (10 MB each, 50 MB total), and use **Import page**. A completed
import can create a source chat with attribution, up to 6,000 text characters and
its saved images. Images are not automatically read/OCRed by the chat model.
**Stop import** stops active work; switching modes lets it continue. Either entry
point can recover the active import. Finish/stop an active chat reply before
opening a new source chat. Importing does not index Knowledge.

The importer retains explicit snapshots and does not share Browser cookies,
execute page JavaScript or become an authenticated crawler. Temporary research/
monitoring does not write page snapshots into that importer cache.

Transport validates public destinations and all DNS answers, pins checked
addresses with TLS hostname verification, disables environment proxy trust and
revalidates redirects. Credential-bearing URLs, private/mixed DNS, HTTPS downgrade
and redirect escapes are rejected.

Page/image retrieval respects robots rules, pacing, cooldowns and bounded byte/
pixel/extraction limits. Temporary robots failures fail closed. Search API calls
use their fixed provider contracts. Sources cannot supply arbitrary headers,
cookies, paths, scripts or debugger commands.

[Browser](BROWSER.md) · [Tool execution](TOOL_REGISTRY.md) ·
[Verification and live-provider limits](VERIFICATION.md)
