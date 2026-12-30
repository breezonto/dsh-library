# REQ-0 — Baseline requirements (dsh-library)

> This is the baseline requirements document. New requirements are added as
> `REQ-1.md`, `REQ-2.md`, … in this folder, one file per requirement/feature,
> edited by hand as the plugin evolves. Update the status in this file as work
> lands; `REQ-N.md` files capture *proposals*, not necessarily done work.

## Functional requirements (current state)

| # | Requirement | Status |
|---|---|---|
| 1 | Left-sidebar **Library** entry (beside Plugins / Automation tasks) that opens the root-scoped `main` page in its own browser tab (or desktop window) at `?library=1`; the tab hides the shell's left sidebar and is titled `DSH Plaza | Library`, while the current tab returns to its previous panel. If the new tab is blocked, the Library opens inline. | ✅ |
| 2 | **Mounted library directories:** a persisted list of absolute directories (DSH storage unit `library`), editable from the panel's **Directories** dialog with a typed path or DSH's in-app directory browser dialog. Only mounted directories can be accessed. | ✅ |
| 3 | **Confined file browser:** one directory level at a time, location list, **Up**, refresh, and a foldable sidebar; hidden names, common build/dependency directories, and symbolic links are skipped. | ✅ |
| 4 | Edit / Preview modes with a mode switch. | ✅ |
| 5 | Auto-detected file-type label (Markdown, JSON, CSV, XML, plain text) with syntax highlighting; renderers are an extensible registry. | ✅ |
| 6 | Save text edits to disk through the Host API (atomic write, no terminal); PDFs and images remain preview-only. | ✅ |
| 7 | Read-only binary preview: `.pdf` files render with PDF.js in a plugin-controlled canvas viewer (no browser PDF chrome) with page navigation, Ctrl+wheel/button zoom, plain-wheel scrolling/page flipping, fit width/page, rotate, single-page/vertical-continuous/horizontal-continuous modes (bottom-right switch), contents/thumbnail sidebar, download, print, fullscreen, drag-to-pan, and keyboard shortcuts; raster images (PNG, JPEG, GIF, WebP, BMP, ICO, AVIF) render in a pan/zoom view; the text-only Edit/Preview/Save controls are hidden for binary files. | ✅ |
| 8 | **PDF book gallery:** the **Books** view lists PDFs under the current directory (optionally recursively), shows page-one cover thumbnails rendered with PDF.js, supports title/path search, and opens a book in the file view. | ✅ |
| 9 | Remember the last browsed directory across view re-entry when it is still inside a mounted directory (browser `localStorage`). | ✅ |
| 10 | Docs in `docs/` plus this `requirements/` folder. | ✅ |

## Non-functional requirements

- **Security:** every Host request is resolved against the mounted directories
  (lexical containment + real path + no symlink segments); hidden and excluded
  entries are skipped; binary files are never written; request/file sizes are
  capped. No `dangerouslySetInnerHTML`; link/image URLs are restricted to
  `http(s)://`, `mailto:`, `#`, and root-relative paths.
- **Extensibility:** a new text renderer is one `FILE_TYPES` entry (`render`);
  a new binary type is a `binary: true` + `kind` entry plus a view branch. The
  Host API and storage are isolated in `host/`.
- **Localization:** 8 locales for runtime strings and display metadata
  (en, es, zh, ja, fr, de, ru, pt).
- **Robustness:** HTTP responses are checked (`response.ok`); saving reports
  failures; render errors degrade to a message; scans/listings report
  truncation; the panel is wrapped in an error boundary.
- **Zero build step:** plain JavaScript, no npm dependencies for the plugin
  itself. PDF.js is vendored as static assets.

## Constraints (imposed by DSH)

1. **The Host is the only filesystem side.** The browser half talks to
   `/api/library`; the route uses `webServer` and the `storage` backend.
2. **Static bundles can't import Harness packages.** The client factory may
   only `require('react')`; it can use dynamic `import()` of same-origin URLs
   for the vendored PDF.js.
3. **Mounted directories are the trust boundary.** Paths outside the mounts,
   symlink segments, hidden entries, and excluded folders are refused.
4. **Storage unit:** `{ name: 'library', version: 1, tables: ['settings'] }`,
   key `settings.directories`.
5. **The `main` panel is root-scoped and opens in a standalone tab.** The
   Library no longer depends on the session, `workspaceFiles`, the terminal
   controller, or `sidebarRight`. `ctx.layout.selectPanel('library')` selects
   the panel in its `?library=1` tab; Plaza's shell branding defers to the
   Library's `DSH Plaza | Library` title while that panel is active.
6. **Bounded work:** directory listings cap at 2000 entries; book scans cap at
   2000 books / 20,000 entries / depth 12; reads cap at 64 MiB; writes cap at
   16 MiB.
7. **DSH `/api` routes require the page's authenticated cookie.** Plain curl
   receives 401 even when the route exists.

## Roadmap (not implemented)

- PDF metadata (title, author, page count) instead of filename-only titles.
- Persistent cover thumbnails or a larger caching strategy.
- Create, rename, move, and delete files from the Library.
- File-name search across a mounted directory tree.
- A split Markdown editor with live preview.
- Syntax highlighting in Edit mode.
- Additional text/binary renderers (YAML, TOML, TSV, audio, video, …).
- Bulk operations and a recent-directories list.
- Optional mounting of library directories into the composer's `@` file
  references.

## Convention for `REQ-N.md`

Each future requirement file should state, at minimum:

- **Summary** — one line.
- **Motivation** — why.
- **Acceptance criteria** — checkable outcomes.
- **Design notes / constraints** — anything DSH-specific.
- **Status** — proposed / in-progress / done / blocked.
