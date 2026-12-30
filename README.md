# dsh-library

A DeepSeek Harness (DSH) plugin that manages **mounted library directories of
source files** from a **Library** panel in the left sidebar that opens in its
own browser tab (or desktop window). It browses the mounted directories, edits
and previews text files, previews PDFs and images, and shows PDF books in a
cover gallery.

## Documentation

- [`AGENTS.md`](AGENTS.md) — shared context for AI agents (read this first).
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — components, data flow, API, extension points.
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — install, debug loop, extension recipes.
- [`docs/requirements/REQ-0.md`](docs/requirements/REQ-0.md) — current requirements; `REQ-N.md` files are feature proposals and design notes.
- [`docs/WIKI.md`](docs/WIKI.md) — FAQ, troubleshooting, glossary.

## Features

- **Standalone Library browser tab** — selecting **Library** opens `?library=1`
  in a new browser tab (or a new window in the desktop application). That tab
  selects the Library main panel, hides the shell's left sidebar, and titles the
  tab **DSH Plaza | Library**; the current tab returns to the panel it was
  showing. If the browser blocks the new tab, the Library opens inline.
- **Mounted library directories** — add any number of absolute host directories
  (the same idea as Plaza's workspace setting). The list is persisted in DSH
  storage, survives reloads and restarts, and can be edited from the panel's
  **Directories** dialog. **Browse…** opens DSH's in-app directory browser (the
  same **Select folder** dialog used by workspace directory flows); a typed
  path works as a fallback. Only listed directories are accessible.
- **Confined file browser** — browse one directory level at a time below a
  mounted directory, with **Up**, refresh, a location list, and a foldable
  sidebar. Hidden entries, common build/dependency folders, and symbolic links
  are not shown.
- **Edit / Preview modes** — toggle between a plain text editor and a rendered
  preview for Markdown, JSON, CSV, XML, and plain text, with syntax
  highlighting and a file-type label.
- **Save to disk** — writes text edits back through the Host API (atomic
  replacement, same directory, no terminal). PDFs and images remain
  preview-only.
- **PDF and image previews** — `.pdf` files render with PDF.js in a canvas
  viewer that uses the Library's own controls (no browser PDF chrome): page
  navigation, Ctrl+wheel/button zoom, plain-wheel scrolling/page flipping, fit
  width/page, rotate, single-page/vertical-continuous/horizontal-continuous
  modes (switch at the bottom-right), contents/thumbnails sidebar, download,
  print, fullscreen, drag-to-pan, and keyboard shortcuts. Raster images render
  in a pan/zoom view. The text-only Edit/Preview/Save controls are hidden for
  both.
- **PDF book gallery** — the **Books** view scans the current directory for
  PDFs (optionally recursively), renders each first page as a cover thumbnail
  with PDF.js, and offers title/path search. Clicking a book opens it in the
  file viewer.
- **Remembers your place** — the last browsed directory is restored on
  re-entry when it is still inside a mounted directory.
- **Localization** — English, Spanish, Chinese, Japanese, French, German,
  Russian, and Portuguese.

## Requirements

- DeepSeek Harness `^0.4.1-alpha.1`.
- The Web GUI, the `storage` backend, and the `webServer` service (all ship
  with DSH).
- A browser that supports ES module dynamic imports and module Workers (for
  the PDF viewer and cover gallery). Text editing works without them; the PDF
  viewer shows an error and covers fall back to a placeholder.

## Install

1. Copy this directory somewhere on disk (it is a local bundle).
2. In DSH, open **Settings → Plugins → Add plugin** and choose the directory
   containing `package.json`.
3. Enable the **Library** row if it is not enabled automatically.

Or, if you manage plugins through the plugin manager, install the bundle from
this directory (`install_bundle`).

## Usage

1. Click **Library** in the left sidebar; it opens in a new browser tab titled
   **DSH Plaza | Library** (or a new window in the desktop application). The
   original tab returns to its previous panel. If your browser blocks the new
   tab, the Library opens in the current tab.
2. Click **Directories**, then **Browse…** (or type an absolute path) to add
   one or more library directories. **Done** closes the dialog.
3. In the **Files** view, pick a directory in the right sidebar and click a
   file to open it. A document header above the file shows the filename and
   type badge; text files also get **Edit** / **Preview** and **Save** there.
   The PDF viewer keeps its own toolbar below it.
4. Use the **Files** / **Books** switch at the top of the right sidebar to see
   PDFs under the current directory as a cover gallery. Use **Include
   subfolders** to change the scan scope and the search field to filter. Click a
   cover (or card) to open that PDF.
5. In the PDF viewer, use the toolbar for page navigation, zoom, fit width/page,
   rotate, download, print, and fullscreen. The sidebar switches between
   **Contents** (the document outline) and **Thumbnails**. The mode switch in the
   bottom-right corner chooses single page, vertical continuous scroll, or
   horizontal continuous scroll. Ctrl + mouse wheel zooms around the pointer;
   a plain wheel scrolls (and flips to the previous/next page at the edges in
   single-page mode, or scrolls horizontally in horizontal mode). Dragging
   pans, and ←/→ or Home/End change pages.
6. Return to **Directories** at any time to add or remove mounts. Removing the
   directory containing the current file closes that file.

## Architecture

The bundle has a real Host half now:

- **Host (`index.js` + `host/`)** — persists the mounted directory list in DSH
  storage and serves a small same-origin API under `/api/library`. It lists
  directories, scans PDFs, reads files, writes text files atomically, and
  serves the vendored PDF.js assets. Every path is resolved against the
  mounted directories (lexical containment + real path + no symlink segments).
- **Client (`client.js`)** — a static bundle that registers into the
  `sidebar.panellist` and `main` slots. It renders the Library panel, the
  directory browser, the settings dialog, the editor/preview views, and the
  PDF book gallery. Selecting the Library entry opens `?library=1` in a new tab
  and leaves the current tab's panel unchanged; that tab selects the `library`
  main panel through `ctx.layout`, hides the shell sidebar, and owns the
  `DSH Plaza | Library` title. It reads/writes through `/api/library` and
  dynamically imports the vendored PDF.js only when a cover or PDF page is
  rendered.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full component map
and [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) for extension recipes.

## Known limitations

- **Library access is limited to mounted directories.** There is no arbitrary
  folder browsing; add a directory first.
- **Browse… needs DSH's in-app directory browser** (shipped with the Web GUI).
  If that surface is unavailable, the native picker is attempted and a typed
  absolute path still works.
- **Hidden and excluded entries are not listed**, and symbolic links inside a
  mounted directory are refused (including directory links). The mounted path
  itself may be a link.
- **PDFs and images are preview-only.** There is no binary editing or save.
- **The PDF viewer renders pages as a canvas.** In-document search and
  selectable text are not implemented yet; use **Download** for those.
- **The Library opens in a new browser tab.** If the browser blocks
  `window.open`, it falls back to showing the Library inline in the current tab.
- **Book titles come from filenames.** PDF metadata is not read yet, so the
  title is the filename without `.pdf`.
- **Covers are cached in memory** for the current page session and come from
  page one of each PDF. Files over 64 MiB are refused by the read route;
  encrypted or malformed PDFs keep a placeholder cover.
- **Scanning is capped** (2000 books, 20000 entries, depth 12) and reports when
  a folder is truncated.
- **No file creation, rename, or delete yet.** The Library edits existing text
  files.
- **Unsaved edits are discarded** when you switch files.
- The editor is a plain textarea (no syntax highlighting while editing).
