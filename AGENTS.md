# AGENTS.md

> Shared context for AI agents and any base model working on this repository.
> Read this first; the files in `docs/` hold the full details.

## What this is

**dsh-library** is a DeepSeek Harness (DSH) plugin that adds a **Library**
entry to the left sidebar that opens in its own browser tab (or desktop
window). It manages a persisted list of **mounted library directories**,
browses them, edits and previews text files, previews PDFs and images, and
shows PDF books in a cover gallery. The Host half serves a same-origin
`/api/library` API; the Client half is a static browser bundle.

## Critical DSH constraints (do not re-learn these the hard way)

1. **The Host is the only trusted filesystem side.** The Client must never
   read or write files directly. It calls `/api/library` (same origin) for
   settings, directory listings, PDF scans, file bytes, and text writes. The
   Host resolves every path against the mounted directories and refuses paths
   outside them, symlink segments, hidden entries, and excluded directories.
   The mounted path itself is the trust anchor; symlink segments below it are
   refused.
2. **A static bundle's client half** (`window.__ModuleLoader__.load` +
   `factory(require)`) can only `require('react')` from the module table. It
   must not import `@deepseek-ai/dsh-*` packages and must not use
   `host.call` / `harness.handle`. It can use browser APIs and dynamic
   `import()` of same-origin URLs (the PDF cover gallery does this).
3. **PDF.js is vendored, not an npm dependency.** `vendor/pdfjs/` contains the
   PDF.js 6.3.289 generic build, worker, cmaps, standard fonts, and wasm
   assets. The Host serves them at `/api/library/vendor/pdfjs/*`; the Client
   imports `pdf.min.mjs` lazily on the first visible book card. Do not bundle
   PDF.js into `client.js`.
4. **The mounted directory list lives in DSH storage**, in the JSON KV unit
   `{ name: 'library', version: 1, tables: ['settings'] }`, key
   `settings.directories`. The Host API validates new paths and rejects
   missing or non-directory paths on `PUT /api/library/settings`.
5. **The `main` panel is root-scoped.** The Library page no longer needs a
   session id and no longer uses `workspaceFiles`, the terminal controller, or
   the on-screen session. Do not reintroduce `sidebarRight`/`remote.terminal`
   dependencies.
6. **Response handling:** `fetch` rejects only on transport errors. Check
   `response.ok`; error bodies are `{ "error": "message" }`. The Client turns
   them into visible error text. The Host maps expected errors to 400/403/404/
   413/405 and logs unexpected 500s.
7. **Guard nullable state in effects.** A previously loaded file or directory
   can become unreachable when a mount is removed or the selection changes.
   Check `fileText.absolutePath === selectedPath` before using bytes, clear
   selections outside the current mounts, and keep the panel in an error
   boundary.
8. **A running Host may need a restart.** Recomposition can answer
   `application: 'restart-required'` (for example `package-moved`). That means
   the loaded Host code is still the old copy; the new `/api/library` route
   may not be live until DSH restarts. Client HMR is separate. Test Host code
   with `npm test`, and probe the API after a restart or with an authenticated
   request from the page.
9. **`engines.dsh` must match the running DSH.** The manifest currently
   targets `^0.4.1-alpha.1`; read `Runtime.getVersion` before changing it.
10. **Adding a directory uses DSH's in-app directory browser.** This profile's
    composed picker serves `browse`, so `uiWorkspace.pickDirectory()` fails with
    `directoryPicker.pick needs the native capability`. The Settings dialog
    opens the reusable `directory.browser.dialog` Factory through the standard
    `renderFactorySlot` prop and supplies `uiWorkspace.listDirectory` (and
    `createDirectory`). Keep the native `pickDirectory()` path only as a
    fallback for profiles without the in-app dialog.
11. **The Library opens in its own browser tab.** Selecting the Library entry
    opens `?library=1` in a new browser tab/window and restores the previous
    panel in the original tab; if `window.open` is blocked it falls back inline.
    The `?library=1` page selects `main` key `library` through
    `ctx.layout.selectPanel('library')`, sets `data-library-surface`, marks the
    shell frame/sidebar column, and hides the shell's left sidebar. The plugin
    owns the browser title `DSH Plaza | Library` while `library` is active;
    `dsh-plaza` shell branding must keep deferring for the `library` panel or
    the two plugins will fight over `document.title`.

## Where things live

| File | Purpose |
|---|---|
| `index.js` | Host entry: registers the `/api/library` route and owns the settings store. |
| `host/paths.js` | `~` expansion, absolute path normalization, mount containment, directory-list validation. |
| `host/files.js` | Listing, PDF book scanning, file read, atomic text write, MIME types, limits. |
| `host/settings.js` | DSH storage unit and validated `settings.directories` get/put. |
| `host/routes.js` | HTTP route: settings, list, books, file GET/PUT, vendor PDF.js assets. |
| `host/vendor.js` | Safe segment-checked reader for the vendored PDF.js files. |
| `client.js` | Browser half: Library panel, standalone-tab bootstrap, directory browser, settings modal, editor/preview, book gallery, i18n. |
| `cordis.patch.yml` | Loader patch that inserts the plugin row. |
| `package.json` | Manifest (`dsh.bundle` + `dsh.client` + `engines.dsh`), test script. |
| `vendor/pdfjs/` | Vendored PDF.js assets (Apache-2.0, see its README/LICENSE). |
| `test/library.test.mjs` | Node test suite for the Host API/file logic (no dependencies). |
| `test/client.test.mjs` | Dependency-free client test for the standalone Library tab redirect, title, and surface state. |
| `locale/*.json` | Display metadata (`meta.title` / `meta.description`). |
| `docs/ARCHITECTURE.md` | Components, data flow, API, extension points. |
| `docs/DEVELOPMENT.md` | Setup, debug loop, test and extension recipes. |
| `docs/requirements/REQ-0.md` | Current requirements; `REQ-N.md` files are feature proposals/notes. |
| `docs/WIKI.md` | FAQ, troubleshooting, glossary. |

## Extension cheatsheet

- **Add a text file type (YAML/TSV/…):** add one entry to `FILE_TYPES` in
  `client.js` (`{ id, label, match(name), render(text) }`). No Host change is
  needed because `/api/library/file` serves bytes for any file in a mount.
- **Add a binary preview kind:** add a `FILE_TYPES` entry with
  `{ binary: true, kind, match }`, extend `binaryMimeFor` with its MIME, and
  add a body branch in `LibraryPage` that renders from `fileText.data` (PDFs
  feed `PdfViewer`; images use `useObjectUrl`). The `binary` flag forces Preview
  and disables Edit/Save.
- **Change the mounted-directory API:** edit `host/files.js` /
  `host/routes.js`, add a test in `test/library.test.mjs`, and update
  `docs/ARCHITECTURE.md`.
- **Add a tool/action to the Library UI:** edit `LibraryPage`'s top bar
  (`header`), the selected-file document header (`docBar`), or the Books
  toolbar. Keep the layers separate: the top bar holds only the Library title
  and **Directories**; the **Files**/**Books** view switch lives in the
  directory sidebar (`DirectoryBrowser`, including its folded rail); a selected
  file gets its own document header with the filename, type badge, and (text
  files only) **Edit**/**Preview** and **Save**. Do not mix global controls and
  file controls in one row; the PDF toolbar remains inside `PdfViewer`. Keep UI
  state in React hooks; use `apiJson`/`fetchBytes` for Host access and `t(...)`
  for visible text.
- **Add a locale:** extend every dictionary in `client.js`'s `apply` and add
  `locale/<id>.json`; all locales fall back to English but new keys should be
  translated.
- **After a change:** run `npm test`; `node --check client.js index.js
  host/*.js`; then recompose with `plugin_manager set_plugin` for
  `include:dsh-library`. Check for `application: applied`; if it reports
  `restart-required`, tell the user a restart is needed. Verify registration
  with `cordis_inspect` → `Slots.listSubTree` `{ root: 'sidebar.panellist' }`
  (expect an `active` `library` occupant, order 5) and `{ root: 'main' }`
  (expect an `active` `library` key). The client test also covers the
  standalone tab redirect, title, and surface state; verify the new tab opens
  from the live UI (or falls back inline when popups are blocked).
