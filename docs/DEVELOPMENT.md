# dsh-library — Development Guide

## Requirements

- DeepSeek Harness `^0.4.1-alpha.1` (read `Runtime.getVersion` before changing
  `engines.dsh`).
- A running DSH profile with the Web GUI, the `storage` backend, and the
  `webServer` service.
- No build step: the bundle is plain JavaScript. PDF.js is vendored under
  `vendor/pdfjs/`; it is not installed from npm.

## Install (local bundle)

1. Put this directory somewhere on disk.
2. In DSH: **Settings → Plugins → Add plugin**, choose this directory.
3. Or via the plugin manager: `install_bundle` with the directory as `target`.

## Host tests

```sh
npm test
```

`test/library.test.mjs` uses `node:test` and temporary directories. It covers
path containment and symlink refusal, directory listing, PDF scanning (including
depth/caps), read/write limits and atomic writes, settings persistence, and the
HTTP route including vendor asset serving. `test/client.test.mjs` exercises the
standalone-tab redirect, URL construction, and `DSH Plaza | Library` title with
a dependency-free DOM/service harness. No dependencies are needed.

Also syntax-check after editing:

```sh
node --check index.js
node --check host/*.js
node --check client.js
node --check test/library.test.mjs
```

## Debug loop (fast iteration)

1. Edit `client.js` (UI) or `index.js` / `host/*.js` (Host).
2. Run `npm test` and the syntax checks.
3. Re-compose the plugin: `plugin_manager` `set_plugin`,
   `target: 'include:dsh-library'`, `enabled: true`.
   - `application: applied` means the new code is live.
   - `application: restart-required` (often `restartReason: 'package-moved'`)
     means the running process still uses the old Host code. Restart DSH and
     re-check.
4. Verify registration live: `cordis_inspect` → `Slots.listSubTree`
   `{ root: 'sidebar.panellist' }` (expect an `active` occupant with
   `id: 'library'`, `order: 5`) and `{ root: 'main' }` (expect an `active`
   `library` key).
5. Open the Library from the left sidebar. A new browser tab/window should open
   with `?library=1`, its title should read `DSH Plaza | Library`, the shell's
   left sidebar should be hidden there, and the original tab should return to
   its previous panel. If popups are blocked, the Library opens inline instead.
6. The Host API is same-origin and authenticated by DSH. From the browser page
   (or an authenticated cookie session), check:
   - `GET /api/library/settings`
   - `PUT /api/library/settings` with `{ "directories": ["/abs/path"] }`
   - `GET /api/library/list?path=/abs/path`
   - `GET /api/library/books?path=/abs/path`
   - `GET /api/library/file?path=/abs/path/file.pdf`
   - `GET /api/library/vendor/pdfjs/pdf.min.mjs`
   Plain `curl` without the page's cookie receives 401 from DSH's `/api`
   authentication fence; that is expected.

## Manual test checklist

1. Click **Library** in the left sidebar. With no mounts, the empty state
   offers **Add directory**.
2. Open **Directories**, add a real directory (typed path or **Browse…**, which
   opens DSH's in-app Select folder dialog), then **Done**. The location list
   shows it and the current folder lists its children.
3. Navigate with folder rows, **Up**, and the refresh button. Hidden files,
   `node_modules`/`.git`-style directories, and symlinks are absent.
4. Pick a text file, edit it, toggle Preview, and Save. Re-open it (or read it
   from disk) to confirm the write. No terminal appears.
5. Pick a `.pdf`: the browser viewer renders it. Its document header shows only
   the filename and type badge; the text-only Edit/Preview/Save controls are
   absent.
6. Pick an image: the pan/zoom image view renders; its document header also
   shows only the filename and type badge.
7. Use the **Files**/**Books** switch at the top of the right sidebar to open
   **Books**. The current directory's PDFs appear as cards. With **Include
   subfolders** on, nested PDFs are included; the search field filters by
   title/path. Covers load lazily from page one; a corrupt/encrypted PDF keeps
   the PDF placeholder.
8. Click a book card: the view switches to Files with that PDF selected.
9. Remove the mount containing the current file: the selection clears and the
   location list/empty state recover.
10. Error paths: an unreadable file, a removed mount, a write to a read-only
    location, and a huge PDF should show a visible error, not a silent no-op.

## Adding a file type

### Text (YAML, TSV, …)

In `client.js`, add an entry to `FILE_TYPES` **before** the catch-all `text`
entry:

```js
{
  id: 'json',
  label: 'JSON',
  match: (name) => /\.(json|jsonc)$/i.test(name),
  render: (text) => {
    let parsed;
    try { parsed = JSON.parse(text); }
    catch { return h('div', { className: 'ce-status ce-status-error' }, 'Invalid JSON'); }
    return h('pre', { className: 'ce-plain' }, JSON.stringify(parsed, null, 2));
  },
}
```

No Host change is needed: the file route serves bytes for any file below a
mount.

### Renderer contract

- `match(name)` → boolean, used for detection.
- Text type: `render(text)` → React element(s), called only in Preview mode and
  wrapped in a try/catch by the view.
- Binary type: `binary: true` + `kind` and **no** `render`. The view renders it
  from `fileText.data` and disables Edit/Save. PDF (`kind: 'pdf'` →
  `PdfViewer`) and image (`kind: 'image'` → `ZoomImage`) are the reference
  implementations.
- Renderers use `React.createElement` (no JSX) and theme tokens
  (`var(--dsw-alias-*)`).

### New binary kind

1. Add the `FILE_TYPES` entry with `binary: true` and a `kind`.
2. Extend `binaryMimeFor(type, name)` with the MIME.
3. Add a body branch in `LibraryPage` (or a dedicated viewer such as
   `ZoomImage`/`PdfViewer`). Images use `useObjectUrl(fileText.data, mime)`;
   PDFs pass the bytes to `PdfViewer`.
4. If the Host should refuse writes to this kind, add its extension to
   `BINARY_WRITE_EXTENSIONS` in `host/files.js` and cover it in the tests.

## Extending the Host

- Directory scanning, file reads, and writes live in `host/files.js`. Keep the
  mount-containment check (`resolveMountPath`) on every new operation.
- Add a route in `host/routes.js` and a test in `test/library.test.mjs`.
  Expected failures should be `LibraryError(status, message)` so the route
  emits `{ error }` with the right status.
- Settings fields belong in `host/settings.js`; validate them on write and
  sanitize on read.
- Do not read/write arbitrary absolute paths outside the mounted directories.
- Do not follow symlinks in listings/scans or traversals.

## PDF cover engine

- Assets live in `vendor/pdfjs/` (generic build `6.3.289`): `pdf.min.mjs`,
  `pdf.worker.min.mjs`, `cmaps/`, `standard_fonts/`, `wasm/`, `LICENSE`.
- The Host serves `vendor/pdfjs/*` through `/api/library/vendor/pdfjs/*` with
  `host/vendor.js`'s segment validation.
- The Client's `loadPdfjs()` imports `pdf.min.mjs` lazily and sets
  `GlobalWorkerOptions.workerSrc`. `renderBookCover` calls `getDocument` with
  cMap/standardFont/wasm URLs, renders page 1 to a canvas, and returns a JPEG
  data URL. `PdfViewer` shares the same loader/options and renders the current
  page (with the plugin's own toolbar, Ctrl+wheel zoom, plain-wheel
  scrolling/page flipping, outline/thumbnail sidebar,
  rotate, download, print, fullscreen, and keyboard shortcuts) instead of an
  `<iframe>`. The bottom-right switch selects single-page, vertical continuous,
  or horizontal continuous mode; `PdfPageView` renders continuous pages lazily
  and `PdfThumbnail` renders sidebar previews lazily.
- Covers are limited to 2 concurrent renders and cached in memory by
  path/size/mtime. Cards observe visibility with `IntersectionObserver`.
- If you update PDF.js, copy the matching assets and keep the version noted in
  `vendor/pdfjs/README.md`.

## Coding rules

- The client half is a single `window.__ModuleLoader__.load` factory; keep
  everything inside it. Only `require('react')` is allowed; no Harness package
  imports.
- Register resources inside `apply` via `ctx.effect(...)` / `ctx.slots.inject`.
- Keep per-panel state in React hooks. Use `apiJson` / `fetchBytes` for Host
  access; do not call `remote.workspaceFiles` or `remote.terminal`.
- Visible text goes through `t(...)` (locale namespace `dsh-library`); add new
  keys to all 8 dictionaries in `apply` and translate the metadata in
  `locale/*.json`.
- No `dangerouslySetInnerHTML`; build markup with `React.createElement`.
- Host code should stay dependency-free (Node built-ins only) and pass
  `npm test`.

## Useful verification facts

- `cordis_inspect` (Host) `Runtime.getVersion` → running DSH version.
- `cordis_inspect` (Client) `Slots.listSubTree` → live slot occupants.
- `cordis_inspect` (Client) `Service.listService` → available client services.
- `cordis_inspect` (Client) `Theme.listTokens` → theme token names.
- DSH's `/api` routes require the page's authenticated cookie; unauthenticated
  `curl` returns 401 even when the route is registered.
