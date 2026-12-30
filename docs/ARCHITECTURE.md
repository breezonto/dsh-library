# dsh-library — Architecture

## Overview

`dsh-library` is a DSH **bundle**: a package whose `package.json` declares
`dsh.bundle.patch` and `dsh.client`. It has a Host half that owns the mounted
library directories and a static browser half that renders the Library panel.

Selecting the Library entry in the shell opens the current page with
`?library=1` in a new browser tab (or desktop window). That tab selects the
`main` panel keyed `library`, hides the shell's left sidebar, and owns the
browser title `DSH Plaza | Library`; the original tab restores whatever panel
it was showing. If `window.open` is blocked, the Library stays inline in the
current tab.

```
browser (client.js)                          Host process (index.js + host/)
┌──────────────────────────────┐             ┌──────────────────────────────────┐
│ sidebar.panellist "library" │             │ /api/library (webServer route)    │
│ main "library"               │             │  settings  list  books  file      │
│   LibraryPage (React)        │── fetch ───▶│  vendor/pdfjs/*                   │
│   ├─ SettingsModal           │             │ host/files.js  host/paths.js      │
│   ├─ DirectoryBrowser        │             │ host/settings.js → DSH storage    │
│   ├─ useFileContent          │             │   (KV unit "library")             │
│   ├─ BooksGallery/BookCard   │             │ vendor/pdfjs (PDF.js 6.3.289)     │
│   ├─ ZoomImage               │             └──────────────────────────────────┘
│   └─ PdfViewer               │
└──────────────────────────────┘
        │ dynamic import /api/library/vendor/pdfjs/pdf.min.mjs
        └──────────────────────────────────────────────▶ PDF covers + page viewer
```

## Host components

### `index.js`

Exports `inject = ['storage', 'webServer']` and `apply(ctx)`. It:

1. creates a settings store over the DSH JSON storage backend;
2. resolves the vendored PDF.js directory;
3. registers the `/api/library` prefix route with `ctx.webServer.register`;
4. closes the storage unit when the plugin disposes.

### `host/paths.js`

- `expandHome` / `normalizeAbsolute` — support `~` and absolute paths.
- `normalizeDirectories` — validates a client directory list (array of
  absolute paths, at most 32, deduplicated, path length capped).
- `sanitizeStoredDirectories` — drops malformed values on read.
- `isWithinOrEqual` — mount containment with a separator-aware prefix check.

### `host/files.js`

All filesystem logic, with no HTTP knowledge:

| Function | Behavior |
|---|---|
| `resolveMountPath` | Chooses the most specific mount, requires real-path containment, and rejects every symbolic-link segment below the mount in the requested path. The mount path itself may be a link. |
| `listDirectory` | Returns one level of direct children (dirs before files). Hidden names, `EXCLUDED_DIRECTORIES`, and symlinks are skipped; caps at 2000 and reports `truncated`. |
| `scanBooks` | BFS below a directory with a recursive flag, depth cap 12, 2000-book cap, and 20,000-entry scan cap. Finds `.pdf` files (case-insensitive) and returns `{ path, name, title, size, mtimeMs, relativePath }`, sorted by relative path. |
| `readLibraryFile` | Reads a regular file with a 64 MiB limit and a safe content type (PDF/image, plain text for known text extensions, octets otherwise). |
| `writeLibraryFile` | Refuses PDFs/images and non-files, verifies the 16 MiB limit, then atomically writes (same-directory temp + rename, preserving the file mode). |
| `contentTypeFor` | Maps preview/text types. |
| `MAX_*`, `EXCLUDED_DIRECTORIES` | Documented caps and exclusions shared with tests. |

### `host/settings.js`

The `library` KV unit has table `settings`. `settings.directories` is a
string array of absolute paths. `putSettings` validates that each path exists
and is a directory. The store opens the JSON backend lazily; a failed open can
be retried.

### `host/routes.js`

The same-origin prefix route `/api/library`:

| Method | Path | Result |
|---|---|---|
| `GET` | `/api/library/settings` | `{ directories: string[] }` |
| `PUT` | `/api/library/settings` | body `{ directories: string[] }` → `{ ok, directories }` |
| `GET` | `/api/library/list?path=<abs>` | `{ path, entries: [{ name, path, kind }], truncated }` |
| `GET` | `/api/library/books?path=<abs>&recursive=0\|1` | `{ path, books: [{ path, name, title, size, mtimeMs, relativePath }], truncated }` |
| `GET` | `/api/library/file?path=<abs>` | raw bytes with content type |
| `PUT` | `/api/library/file?path=<abs>` | body `{ content: string }` → `{ ok, path, size }` |
| `GET` | `/api/library/vendor/pdfjs/<asset>` | raw PDF.js asset |

Errors are JSON `{ error }` with 400/403/404/405/413/500. Request bodies are
capped (1 MiB for settings, 20 MiB for file writes). `host/vendor.js` ensures
vendor asset paths contain no `..`, empty, or backslash segments and remain
under the vendor root.

### `host/vendor.js`

Reads only files below `vendor/pdfjs/`. It rejects traversal attempts and
serves module JavaScript, wasm, cmap, font, and text content types.

## Client components (all in `client.js`)

- **`FILE_TYPES` / `detectFileType` / `binaryMimeFor`** — renderer registry.
  Markdown, JSON, CSV, XML, and plain text have `render(text)`. PDF and image
  entries set `binary: true` + `kind`; they render from bytes and disable
  editing/saving.
- **`useLibrarySettings`** — loads `/api/library/settings`; exposes status,
  directories, `reload`, and `replaceDirectories`.
- **`useDirectory` / `useBooks`** — abortable fetches for the current directory
  listing and PDF book scan, with a `reload` nonce.
- **`useFileContent(path, binary)`** — fetches `/api/library/file`; decodes
  UTF-8 only for text types. Returns `{ status, text, data, absolutePath,
  error }`.
- **`useObjectUrl`** — creates/revokes a Blob URL for image previews.
- **`SettingsModal`** — manages the mounted directories: list, remove, typed
  path + **Add**, or **Browse…** through the reusable
  `directory.browser.dialog` Factory (`renderFactorySlot` + the standard prop)
  with `uiWorkspace.listDirectory` / `createDirectory` as its source. The
  native `uiWorkspace.pickDirectory()` is only a fallback when the in-app
  dialog is unavailable. Saves through `PUT /api/library/settings`.
- **`DirectoryBrowser`** — the foldable right sidebar: the **Files**/**Books**
  view switch (segmented control when expanded, compact icon buttons in the
  folded rail), location list (mounts), Up, refresh, current path, and one
  directory level of folders/files. It owns no navigation state; `LibraryPage`
  owns `cwd` and `view`.
- **`BooksGallery` / `BookCard`** — the **Books** view. It lists PDFs under
  `cwd`, filters client-side by title/relative path, and lazily renders covers.
- **PDF cover engine** — `loadPdfjs()` dynamically imports
  `/api/library/vendor/pdfjs/pdf.min.mjs`; `renderBookCover` fetches the book
  bytes, opens page 1 with PDF.js, renders it to a canvas, and returns a JPEG
  data URL. A 2-slot queue limits concurrent renders; a 300-entry insertion-
  ordered Map caches covers by path + size + mtime. `IntersectionObserver`
  starts rendering only when a card approaches the viewport. Failures leave a
  styled placeholder.
- **Standalone tab bootstrap** — `apply` injects `ctx.layout` and watches
  `ctx.layout.panelInfo`. Selecting `library` in a normal tab opens
  `?library=1` in a new tab and restores the previous panel. A `?library=1`
  page calls `ctx.layout.selectPanel('library')`; the plugin sets
  `data-library-surface` and the page marks the shell frame/sidebar column, so
  the standalone CSS hides the left sidebar. The plugin also owns the title
  `DSH Plaza | Library` while `library` is active (Plaza shell branding defers
  for that panel).
- **`LibraryPage`** — owns `view` (`files`/`books`), `cwd`, `selectedPath`,
  the settings dialog state, and the text draft/mode/saving state. The top
  Library bar holds only the Library title and **Directories**. The
  **Files**/**Books** switch lives in the directory sidebar. When a file is
  selected in Files view, a separate document header shows the filename and
  type badge, plus **Edit**/**Preview** and **Save** for text files; binary
  files show only the identity, and the PDF toolbar stays inside `PdfViewer`.
  The page keeps `cwd` inside the mounted directories, restores
  `dsh-library.lastCwd`, clears selection when a mount is removed, and opens a
  book from the gallery by switching to the file view.
- **`LibraryBoundary`** — error boundary; a render error shows a message
  instead of blanking the panel.
- **`ZoomImage`** — image preview with bounded zoom/pan.
- **`PdfViewer` / `PdfPageView` / `PdfThumbnail`** — PDF preview with PDF.js.
  Single-page mode renders the current page to a canvas; the bottom-right mode
  switch also offers vertical and horizontal continuous scroll, where
  `PdfPageView` lazily renders each page (`IntersectionObserver`) at the shared
  scale/rotation and a scroll handler tracks the nearest page. The plugin-owned
  toolbar has page navigation, Ctrl+wheel/button zoom, plain-wheel scrolling
  (single-page edge flipping), fit width/page, rotate, download, print,
  fullscreen, and keyboard shortcuts. A toggleable sidebar has
  two tabs: the PDF document outline (resolved to pages) and lazily rendered
  page thumbnails (`PdfThumbnail`). The browser's built-in PDF viewer/toolbar is
  never shown. Fit uses the current page in single mode and page 1 as the
  reference size in continuous modes; canvases render at device-pixel ratio,
  superseded renders are cancelled, and printing renders pages into a separate
  window so the main surface stays plugin-owned.
- **Locales** — all visible text uses `t(...)`, with 8 dictionaries in
  `client.js` and translated metadata in `locale/*.json`.

## Data flow

```
Settings load (GET /settings)
  └─ directories → cwd restored under a mount → DirectoryBrowser + BooksGallery

File open (click a file, or a book card)
  └─ useFileContent GET /file
       ├─ text: draft/savedText, Edit textarea, Preview renderer
       │        Save → PUT /file (JSON {content})
       └─ binary: image Blob URL → ZoomImage; PDF bytes → PdfViewer (PDF.js
          canvas + plugin toolbar); text-only Edit/Preview/Save hidden

Books view
  └─ useBooks GET /books?path=<cwd>&recursive=<0|1>
       └─ BookCard visible → loadBookCover (queue + cache)
            └─ fetch bytes → dynamic import PDF.js → page 1 canvas → data URL
```

## DSH APIs used

| API | Use |
|---|---|
| `ctx.storage.backend.get('json').kv.open(...)` | Persist mounted directories. |
| `ctx.webServer.register({ kind: 'prefix', path: '/api/library', ... })` | Host API + PDF.js asset route. |
| `sidebar.panellist` slot | Left-sidebar Library icon (id `library`, order 5); selecting it opens the Library browser tab. |
| `main` slot | Root-scoped `LibraryPage` (key `library`), selected in the standalone tab. |
| `ctx.layout.panelInfo` / `ctx.layout.selectPanel` | Redirect Library selection to its new tab, skip the redirect in a `?library=1` tab, restore the previous panel, and hide/mark the standalone surface. |
| `ctx.locale.bind/register` | Localized UI text and metadata. |
| `renderFactorySlot('directory.browser.dialog', …)` | Opens DSH's in-app Select folder dialog for adding a mount. |
| `uiWorkspace.listDirectory` / `createDirectory` | Directory source and folder creation for that dialog. |
| `uiWorkspace.pickDirectory()` | Fallback native picker when the in-app dialog is unavailable. |

The panel does **not** depend on `remote.workspaceFiles`,
`remote.terminal`, or `sidebarRight` anymore.

## Extension points

- **New text file type:** add a `FILE_TYPES` entry with `render(text)`.
- **New binary preview kind:** add `binary: true` + `kind`, extend
  `binaryMimeFor`, and add a branch in `LibraryPage` that renders from
  `fileText.data`.
- **New library setting:** add a field to the settings record, validate it in
  `host/settings.js`, expose it through `/settings`, and update
  `SettingsModal`.
- **New Host file operation:** add a function in `host/files.js`, test it in
  `test/library.test.mjs`, and expose a route in `host/routes.js`.
- **New book metadata:** extend `scanBooks` (for example PDF page count or
  title extraction) and `BookCard`.
- **Replace the cover engine:** keep the `loadBookCover(book) → data URL`
  contract; the gallery only depends on that.

## Constraints and implications

- **No arbitrary folder access.** Visibility and writes are a function of the
  mounted directories; mounting is the explicit trust boundary.
- **No terminal dependency for saving.** The Host writes atomically over
  HTTP, so no terminal window flashes and no PTY chunking is needed.
- **Static bundle module table.** Only `require('react')`; PDF.js is loaded
  lazily as an ES module from the Host's vendor route.
- **Browser-only cover rendering.** Covers need module Workers and canvas;
  when the engine or a PDF fails, the card keeps a placeholder and the rest of
  the UI works.
- **Bounded scans and reads.** Caps protect the Host from huge trees and files;
  the UI reports truncation and read failures.
