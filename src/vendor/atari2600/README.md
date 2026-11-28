# Atari 2600 core

Selected source and tests from
https://github.com/mohrt/atari2600 at
`9374aef2bc4bbed097b1cc884645f1a879f8d1ac`, MIT, copyright Monte Ohrt (2026).
See LICENSE and provenance.json for source hashes. No upstream UI, analytics,
network loaders, game files, package dependencies or install scripts are used.
The sole source modification adds a permanent `stop` message to the audio worklet
so pausing releases its processor. The manifest retains the original hash and
records the modified file hash separately.

Workstation owns the worker, lifecycle, local files, controls, audio routing and
save-slot validation outside this folder. The upstream generic snapshot reader
is never used to parse external files. Validate local snapshots against the
current machine's shape before restoring them. Run the retained upstream suites
through tests/frontend/atariCore.test.js when updating this pinned source.
