# REQ-3 — Mounted library directories and PDF book gallery

## Summary

Turn dsh-library from a free folder browser into a repository for **mounted
library directories** and add a **Books** gallery for PDFs in the current
directory.

## Motivation

The Library is meant to manage source files and data that live in known
directories, not to browse the whole machine. Mounting an explicit list of
directories (the same idea as Plaza's workspace setting) gives the user a
stable, persisted library, allows the Host to confine all file access, and
removes the terminal shell the old explorer needed to list folders and save
files. PDF collections are also easier to browse visually than as filenames in
a tree, so the Library needs a cover gallery for books.

## Acceptance criteria

- The panel has a **Directories** dialog that lists the mounted directories,
  removes a directory, adds one from a typed absolute path, and adds one via
  DSH's in-app directory browser dialog (the composed browse picker).
- The mounted list is persisted in DSH storage and survives page reloads and
  DSH restarts.
- The directory browser shows only the mounted directories and their
  descendants. Paths outside the mounts, symlink segments, hidden entries, and
  common build/dependency folders are refused or hidden.
- Text files can still be edited and saved; the save is an atomic Host write
  and no terminal appears.
- PDFs and images still preview read-only with Edit/Save disabled.
- The **Books** view lists PDFs under the current directory (optionally
  recursively), shows a first-page cover for each book, and supports filtering
  by title and relative path.
- Clicking a book opens it in the file view with the PDF selected.
- The Books view reports empty results, scan errors, and truncated scans.
- The last browsed directory and the recursive toggle are remembered in the
  browser; restoration respects the current mounts.

## Design notes / constraints

- **Host API** — `GET/PUT /api/library/settings`, `GET /api/library/list`,
  `GET /api/library/books`, `GET/PUT /api/library/file`, and
  `GET /api/library/vendor/pdfjs/*`. The Host is the only side that touches the
  filesystem.
- **Storage** — JSON KV unit `{ name: 'library', version: 1, tables:
  ['settings'] }`, key `settings.directories` (array of absolute paths).
  `PUT /api/library/settings` rejects missing paths and non-directories.
- **Path safety** — the most specific matching mount wins; the requested path
  and its real path must stay inside that mount; every requested segment is
  checked with `lstat` and rejected if it is a symlink. Listings and scans skip
  hidden names, `EXCLUDED_DIRECTORIES`, and symlink entries.
- **Atomic writes** — a same-directory temporary file is renamed over the
  target; PDFs/images are refused.
- **PDF.js** — vendored at `vendor/pdfjs/` (6.3.289), served by the Host, and
  dynamically imported by the Client only when a cover becomes visible. A
  2-slot queue and an in-memory cache (path + size + mtime) bound the work.
- **Cover fallback** — a styled PDF placeholder is shown when the engine,
  worker, or PDF cannot render; the book remains clickable.
- **Caps** — list 2000 entries; books 2000 / scan 20000 entries / depth 12;
  read 64 MiB; write 16 MiB.
- **Client constraints** — no Harness package imports; React is the only module
  table dependency. The panel no longer needs a Session or the terminal
  controller.
- **Directory browser integration** — adding a mount opens the reusable
  `directory.browser.dialog` Factory through `renderFactorySlot` and supplies
  `uiWorkspace.listDirectory` / `createDirectory`. This works with the composed
  `browse` picker; `uiWorkspace.pickDirectory()` is only the native fallback
  and fails when the picker serves `browse`.
- **DSH gate** — `/api/library` sits behind DSH's authenticated `/api` fence;
  the page's cookie is required.

## Status

done
